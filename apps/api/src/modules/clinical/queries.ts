import {
  ClinicalRepository,
  clinicalMissing,
  consultationSelect,
  type ClinicalRow,
} from './repository.js';
import {
  clinicalCalendarSchema,
  clinicalDashboardSchema,
  clinicalPatientsSchema,
  clinicalHistorySchema,
  publishedClinicalSchema,
  clinicalCatalogSchema,
} from '@el-flaco/contracts';

const patientSelect = `SELECT p.id,p.name,p.species,p.active,p.allergies,p.observations,
 EXISTS(SELECT 1 FROM agenda_appointment a WHERE a.pet_id=p.id AND a.veterinarian_id=$1 AND a.status IN ('confirmed','in_consultation')) AS "canReadFullHistory" FROM owner_pet p`;
function patientProjection<
  T extends { canReadFullHistory: boolean; allergies: string; observations: string },
>(patient: T) {
  return {
    ...patient,
    allergies: patient.canReadFullHistory ? patient.allergies : '',
    observations: patient.canReadFullHistory ? patient.observations : '',
  };
}
export class ClinicalQueries {
  constructor(readonly repo: ClinicalRepository) {}
  async catalog(vet: string) {
    return this.repo.transaction({ id: vet, role: 'veterinarian' }, async (client) =>
      clinicalCatalogSchema.parse({
        diagnoses: (
          await client.query(
            'SELECT id,code,name,demonstration FROM clinical_diagnosis_catalog WHERE active ORDER BY code',
          )
        ).rows,
        services: (
          await client.query(
            'SELECT id,name,demonstration FROM agenda_service WHERE active ORDER BY name',
          )
        ).rows,
      }),
    );
  }
  async dashboard(vet: string) {
    return this.repo.transaction({ id: vet, role: 'veterinarian' }, async (client, now) => {
      const counts = (
        await client.query(
          `SELECT (SELECT count(*)::int FROM clinical_consultation WHERE veterinarian_id=$1 AND completed_at IS NOT NULL) consultations,
      (SELECT count(DISTINCT pet_id)::int FROM clinical_consultation WHERE veterinarian_id=$1 AND completed_at IS NOT NULL) AS "uniquePatients",
      (SELECT count(*)::int FROM agenda_appointment WHERE veterinarian_id=$1 AND status='pending' AND pending_until>$2) pending,
      (SELECT count(*)::int FROM agenda_appointment WHERE veterinarian_id=$1 AND status='confirmed' AND starts_at>$2) upcoming`,
          [vet, now],
        )
      ).rows[0];
      return clinicalDashboardSchema.parse({
        ...counts,
        ...(
          await client.query(
            `SELECT round(avg(score),2)::float8 "averageRating",count(*)::int "ratingsCount" FROM feedback_case WHERE kind='review' AND status='approved' AND veterinarian_id=$1`,
            [vet],
          )
        ).rows[0],
        ratingsAvailability: 'approved_only',
      });
    });
  }
  async calendar(vet: string, date: string, view: 'day' | 'week' | 'month') {
    return this.repo.transaction({ id: vet, role: 'veterinarian' }, async (client) => {
      const range = (
        await client.query<{ from: string; to: string }>(
          `SELECT to_char(date_trunc($2,$1::date::timestamp),'YYYY-MM-DD') AS "from",to_char(date_trunc($2,$1::date::timestamp)+ CASE $2 WHEN 'month' THEN interval '1 month' WHEN 'week' THEN interval '1 week' ELSE interval '1 day' END,'YYYY-MM-DD') AS "to"`,
          [date, view],
        )
      ).rows[0]!;
      const items = (
        await client.query(
          `SELECT a.id,a.code,p.name AS "petName",a.starts_at AS "startsAt",a.status,c.id AS "consultationId" FROM agenda_appointment a JOIN owner_pet p ON p.id=a.pet_id LEFT JOIN clinical_consultation c ON c.appointment_id=a.id WHERE a.veterinarian_id=$1 AND a.starts_at>=($2::date::timestamp AT TIME ZONE 'America/Managua') AND a.starts_at<($3::date::timestamp AT TIME ZONE 'America/Managua') ORDER BY a.starts_at,a.id`,
          [vet, range.from, range.to],
        )
      ).rows;
      return clinicalCalendarSchema.parse(JSON.parse(JSON.stringify({ ...range, items })));
    });
  }
  async patients(vet: string, page: number, search: string) {
    return this.repo.transaction({ id: vet, role: 'veterinarian' }, async (client) => {
      const where = ` WHERE (EXISTS(SELECT 1 FROM agenda_appointment a WHERE a.pet_id=p.id AND a.veterinarian_id=$1 AND a.status IN ('confirmed','in_consultation')) OR EXISTS(SELECT 1 FROM clinical_consultation c WHERE c.pet_id=p.id AND c.veterinarian_id=$1)) AND p.name ILIKE $2`;
      const values = [vet, '%' + search.replace(/[\\%_]/g, '\\$&') + '%'];
      const items = (
        await client.query(patientSelect + where + ' ORDER BY p.name,p.id LIMIT 12 OFFSET $3', [
          ...values,
          (page - 1) * 12,
        ])
      ).rows;
      const total = (
        await client.query('SELECT count(*)::int total FROM owner_pet p' + where, values)
      ).rows[0].total;
      return clinicalPatientsSchema.parse({
        items: items.map(patientProjection),
        total,
        page,
        pageSize: 12,
      });
    });
  }
  async history(vet: string, pet: string) {
    return this.repo.transaction({ id: vet, role: 'veterinarian' }, async (client) => {
      const full = await this.repo.fullAccess(client, vet, pet);
      const patient = (await client.query(patientSelect + ' WHERE p.id=$2', [vet, pet])).rows[0];
      if (!patient) throw clinicalMissing();
      const rows = (
        await client.query<ClinicalRow>(
          consultationSelect +
            ' WHERE c.pet_id=$1 AND ($2 OR c.veterinarian_id=$3) ORDER BY c.started_at DESC,c.id',
          [pet, full, vet],
        )
      ).rows;
      if (!full && !rows.length) throw clinicalMissing();
      const items = [];
      for (const row of rows) items.push(await this.repo.dto(client, row, vet));
      return clinicalHistorySchema.parse({ patient: patientProjection(patient), items });
    });
  }
  async published(
    owner: string,
    pet: string,
    section: 'history' | 'prescriptions' | 'vaccines' | 'exams',
  ) {
    return this.repo.transaction({ id: owner, role: 'owner' }, async (client) => {
      if (
        !(await client.query('SELECT 1 FROM owner_pet WHERE id=$1 AND owner_id=$2', [pet, owner]))
          .rowCount
      )
        throw clinicalMissing();
      const publications = (
        await client.query(
          `SELECT DISTINCT ON (p.consultation_id) p.id,p.consultation_id AS "consultationId",a.code,pet.name AS "petName",u.name AS "veterinarianName",c.completed_at AS "completedAt",p.published_at AS "publishedAt",p.version,p.content FROM clinical_publication p JOIN clinical_consultation c ON c.id=p.consultation_id JOIN owner_pet pet ON pet.id=c.pet_id JOIN agenda_appointment a ON a.id=c.appointment_id JOIN auth_user u ON u.id=c.veterinarian_id WHERE c.pet_id=$1 AND a.owner_id=$2 AND p.section=$3 ORDER BY p.consultation_id,p.version DESC`,
          [pet, owner, section],
        )
      ).rows;
      const items = [];
      for (const publication of publications) {
        const results =
          section === 'exams'
            ? (
                await client.query(
                  `SELECT r.id,r.exam_request_id AS "examRequestId",q.type,to_char(r.performed_on,'YYYY-MM-DD') AS "performedOn",r.observations,r.filename,r.content_type AS "contentType",r.published_at AS "publishedAt",r.created_at AS "createdAt" FROM clinical_exam_result r JOIN clinical_exam_request q ON q.id=r.exam_request_id WHERE q.consultation_id=$1 AND r.published_at IS NOT NULL ORDER BY r.created_at`,
                  [publication.consultationId],
                )
              ).rows
            : [];
        items.push({ ...publication, results });
      }
      return publishedClinicalSchema.parse(JSON.parse(JSON.stringify({ section, items })));
    });
  }
}
