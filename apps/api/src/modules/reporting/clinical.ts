import type { PoolClient } from 'pg';
import type { ReportQuery } from '@el-flaco/contracts';
import { section, period, type ReportSection } from './helpers.js';
const base = `SELECT cc.*,a.service_id,p.species FROM clinical_consultation cc JOIN agenda_appointment a ON a.id=cc.appointment_id JOIN owner_pet p ON p.id=cc.pet_id WHERE cc.completed_at IS NOT NULL AND ($3::uuid IS NULL OR cc.veterinarian_id=$3) AND ($4::text IS NULL OR p.species=$4) AND ($5::uuid IS NULL OR a.service_id=$5)`;
export async function clinicalSections(c: PoolClient, q: ReportQuery): Promise<ReportSection[]> {
  const v = [q.from, q.to, q.veterinarianId ?? null, q.species ?? null, q.serviceId ?? null];
  if (q.kind === 'staff')
    return [
      await section(
        c,
        'Actividad por veterinario',
        'Consultas finalizadas y mascotas únicas por fecha de finalización. Es actividad registrada, no evaluación automática de calidad médica.',
        ['Veterinario', 'Consultas', 'Mascotas únicas'],
        `WITH c AS (${base}) SELECT u.name,count(c.id),count(DISTINCT c.pet_id) FROM agenda_veterinarian av JOIN auth_user u ON u.id=av.user_id LEFT JOIN c ON c.veterinarian_id=u.id AND ${period('c.completed_at')} WHERE ($3::uuid IS NULL OR u.id=$3) GROUP BY u.id ORDER BY count(c.id) DESC,u.name`,
        v,
      ),
      await section(
        c,
        'Valoraciones aprobadas por médico',
        'Por fecha de envío y aprobación vigente. Solo opiniones aprobadas; ocultas/pendientes excluidas. Sin comentarios individuales.',
        ['Veterinario', 'Valoraciones aprobadas', 'Promedio / 5'],
        `SELECT u.name,count(*),round(avg(f.score),2) FROM feedback_case f JOIN auth_user u ON u.id=f.veterinarian_id JOIN agenda_appointment a ON a.id=f.appointment_id JOIN owner_pet p ON p.id=a.pet_id WHERE f.kind='review' AND f.status='approved' AND ${period('f.created_at')} AND ($3::uuid IS NULL OR f.veterinarian_id=$3) AND ($4::text IS NULL OR p.species=$4) AND ($5::uuid IS NULL OR a.service_id=$5) GROUP BY u.id ORDER BY u.name`,
        v,
      ),
      await section(
        c,
        'Quejas vinculadas por médico',
        'Por fecha de envío y estado vigente. Conteo administrativo; no determina responsabilidad ni calidad médica. Sin texto de quejas ni acceso automático del profesional señalado.',
        ['Veterinario', 'Estado', 'Quejas'],
        `SELECT u.name,f.status,count(*) FROM feedback_case f JOIN auth_user u ON u.id=f.veterinarian_id JOIN agenda_appointment a ON a.id=f.appointment_id JOIN owner_pet p ON p.id=a.pet_id WHERE f.kind='complaint' AND ${period('f.created_at')} AND ($3::uuid IS NULL OR f.veterinarian_id=$3) AND ($4::text IS NULL OR p.species=$4) AND ($5::uuid IS NULL OR a.service_id=$5) GROUP BY u.id,f.status ORDER BY u.name,f.status`,
        v,
      ),
    ];
  return [
    await section(
      c,
      'Enfermedades y diagnósticos más atendidos',
      'Categorías registradas en consultas finalizadas, por fecha de finalización y última versión clínica. No se extraen síntomas, detalle diagnóstico ni notas. Un diagnóstico se cuenta una vez por consulta/categoría/certeza. Catálogos locales de demostración no equivalen a una clasificación médica oficial. Máximo 1000 grupos.',
      ['Enfermedad / categoría', 'Código', 'Especie', 'Certeza', 'Consultas', 'Mascotas únicas'],
      `WITH c AS (${base}) SELECT d->>'name',d->>'code',c.species,CASE d->>'certainty' WHEN 'definitive' THEN 'Definitivo' ELSE 'Preliminar' END,count(DISTINCT c.id),count(DISTINCT c.pet_id) FROM c CROSS JOIN LATERAL jsonb_array_elements(c.content->'diagnoses') d WHERE ${period('c.completed_at')} GROUP BY d->>'catalogId',d->>'name',d->>'code',c.species,d->>'certainty' ORDER BY count(DISTINCT c.id) DESC,d->>'name',c.species,d->>'certainty' LIMIT 1000`,
      v,
    ),
    await section(
      c,
      'Vacunas y desparasitaciones más aplicadas',
      'Aplicaciones registradas en consultas finalizadas, por fecha de aplicación. Última versión clínica: cada aplicación se cuenta una vez, sin sumar revisiones. No equivale a producto vendido ni a vacuna prescrita. Máximo 1000 grupos.',
      ['Aplicación', 'Tipo', 'Especie', 'Aplicaciones', 'Mascotas únicas'],
      `WITH c AS (${base}) SELECT p->>'name',CASE p->>'kind' WHEN 'vaccine' THEN 'Vacuna' ELSE 'Desparasitación' END,c.species,count(*),count(DISTINCT c.pet_id) FROM c CROSS JOIN LATERAL jsonb_array_elements(c.content->'prevention') p WHERE (p->>'appliedOn')::date BETWEEN $1::date AND $2::date GROUP BY p->>'name',p->>'kind',c.species ORDER BY count(*) DESC,p->>'name',c.species LIMIT 1000`,
      v,
    ),
    await section(
      c,
      'Medicamentos más recetados',
      'Líneas prescritas en consultas finalizadas del período. Cantidad por la unidad clínica escrita, sin conversiones ni equivalencia automática con productos vendidos. No incluye dosis, instrucciones ni documentos individuales. Máximo 1000 grupos.',
      [
        'Medicamento recetado',
        'Unidad clínica',
        'Consultas',
        'Líneas prescritas',
        'Cantidad prescrita',
      ],
      `WITH c AS (${base}) SELECT p->>'medication',p->>'unit',count(DISTINCT c.id),count(*),sum((p->>'quantity')::numeric) FROM c CROSS JOIN LATERAL jsonb_array_elements(c.content->'prescription') p WHERE ${period('c.completed_at')} GROUP BY p->>'medication',p->>'unit' ORDER BY count(DISTINCT c.id) DESC,p->>'medication',p->>'unit' LIMIT 1000`,
      v,
    ),
    await section(
      c,
      'Exámenes solicitados',
      'Solicitudes de la versión actual de consultas finalizadas del período; no publica resultados ni archivos. Máximo 1000 grupos.',
      ['Examen', 'Consultas', 'Solicitudes'],
      `WITH c AS (${base}) SELECT e->>'type',count(DISTINCT c.id),count(*) FROM c CROSS JOIN LATERAL jsonb_array_elements(c.content->'examRequests') e WHERE ${period('c.completed_at')} GROUP BY e->>'type' ORDER BY count(*) DESC,e->>'type' LIMIT 1000`,
      v,
    ),
    await section(
      c,
      'Mascotas atendidas por especie',
      'Mascotas únicas del período; ninguna identidad o expediente individual.',
      ['Especie', 'Consultas', 'Mascotas únicas'],
      `WITH c AS (${base}) SELECT species,count(*),count(DISTINCT pet_id) FROM c WHERE ${period('c.completed_at')} GROUP BY species ORDER BY count(*) DESC,species`,
      v,
    ),
  ];
}
