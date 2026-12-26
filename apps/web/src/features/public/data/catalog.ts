// Centralized demonstration fixtures, adapted from the supplied visual references.
// This is not the clinic's approved catalog or a set of persisted business records.
export const demoServices = [
  {
    slug: 'consulta-general',
    name: 'Consulta general',
    category: 'Atención clínica',
    icon: 'stethoscope',
    price: 'C$350',
    summary: 'Un primer paso para conocer su salud y acompañar su bienestar.',
    description:
      'Una evaluación clínica que reúne el motivo de la visita, los antecedentes y la exploración física de tu mascota.',
    includes: [
      'Revisión de antecedentes y motivo de consulta',
      'Exploración física y valoración del estado general',
      'Orientación sobre los siguientes pasos del cuidado',
    ],
    vets: ['javier-estrada', 'roberto-zelaya'],
  },
  {
    slug: 'vacunacion',
    name: 'Vacunación',
    category: 'Prevención',
    icon: 'syringe',
    price: 'Desde C$420',
    summary: 'Prevención que acompaña cada etapa de su vida.',
    description:
      'Revisión del esquema preventivo según la especie, la edad y los antecedentes de tu mascota. La indicación corresponde al profesional que la atiende.',
    includes: [
      'Revisión del historial de vacunación',
      'Valoración previa a la aplicación',
      'Orientación sobre el seguimiento preventivo',
    ],
    vets: ['javier-estrada', 'camila-duarte'],
  },
  {
    slug: 'desparasitacion',
    name: 'Desparasitación',
    category: 'Prevención',
    icon: 'shield',
    price: 'Desde C$250',
    summary: 'Cuidado frente a parásitos internos y externos.',
    description:
      'Valoración del control antiparasitario considerando la especie, el peso, el entorno y los antecedentes de tu mascota.',
    includes: [
      'Revisión del control antiparasitario anterior',
      'Valoración individual por el veterinario',
      'Indicaciones para el seguimiento en casa',
    ],
    vets: ['javier-estrada', 'camila-duarte'],
  },
  {
    slug: 'diagnostico-y-examenes',
    name: 'Diagnóstico y exámenes',
    category: 'Diagnóstico y cuidado',
    icon: 'microscope',
    price: 'Según examen',
    summary: 'Información que ayuda a orientar la atención clínica.',
    description:
      'Exámenes complementarios indicados por el veterinario para apoyar la evaluación y el seguimiento clínico.',
    includes: [
      'Orientación sobre el examen indicado',
      'Toma o gestión de muestras, según el estudio',
      'Revisión de resultados durante el seguimiento',
    ],
    vets: ['sofia-morales'],
  },
  {
    slug: 'atencion-preventiva',
    name: 'Atención preventiva',
    category: 'Prevención',
    icon: 'heart',
    price: 'C$320',
    summary: 'Pequeños cuidados de hoy para un mejor mañana.',
    description:
      'Una visita para revisar hábitos, peso y bienestar, y conversar sobre las necesidades de tu mascota en su etapa de vida.',
    includes: [
      'Revisión del bienestar general',
      'Seguimiento del peso y hábitos de cuidado',
      'Orientación preventiva individual',
    ],
    vets: ['javier-estrada', 'camila-duarte'],
  },
  {
    slug: 'cuidado-dermatologico',
    name: 'Cuidado dermatológico',
    category: 'Diagnóstico y cuidado',
    icon: 'paw',
    price: 'C$380',
    summary: 'Atención a su piel, pelaje y comodidad.',
    description:
      'Evaluación de molestias en la piel, el pelaje y los oídos. El profesional determina si se necesitan exámenes o seguimiento adicional.',
    includes: [
      'Revisión del motivo de consulta y antecedentes',
      'Evaluación de piel, pelaje u oídos según el caso',
      'Orientación de cuidado y seguimiento',
    ],
    vets: ['camila-duarte', 'sofia-morales'],
  },
] as const;

export const demoVets = [
  {
    slug: 'javier-estrada',
    name: 'Dr. Javier Estrada',
    area: 'Medicina general',
    specialty: 'Medicina general y preventiva',
    image: 'vet-javier',
    introduction: 'Cuidar empieza por escuchar.',
    biography:
      'Un perfil enfocado en la atención general, la prevención y el acompañamiento de las familias que conviven con animales de compañía.',
    approach:
      'Escuchar los antecedentes, explicar cada paso y construir un seguimiento claro para cada mascota.',
  },
  {
    slug: 'sofia-morales',
    name: 'Dra. Sofía Morales',
    area: 'Diagnóstico',
    specialty: 'Diagnóstico clínico y laboratorio',
    image: 'vet-sofia',
    introduction: 'Entender su salud, paso a paso.',
    biography:
      'Un perfil orientado a los exámenes complementarios y al seguimiento de la información que apoya la evaluación clínica.',
    approach:
      'Relacionar los resultados con la historia de cada paciente y explicar qué aportan a su atención.',
  },
  {
    slug: 'roberto-zelaya',
    name: 'Dr. Roberto Zelaya',
    area: 'Procedimientos',
    specialty: 'Procedimientos y manejo clínico',
    image: 'vet-roberto',
    introduction: 'Atención serena en cada momento.',
    biography:
      'Un perfil dedicado al manejo clínico, los procedimientos ambulatorios y el acompañamiento durante la recuperación.',
    approach:
      'Preparar cada atención con cuidado y compartir indicaciones claras para el seguimiento.',
  },
  {
    slug: 'camila-duarte',
    name: 'Dra. Camila Duarte',
    area: 'Dermatología',
    specialty: 'Dermatología y cuidado preventivo',
    image: 'vet-camila',
    introduction: 'El bienestar también se ve y se siente.',
    biography:
      'Un perfil enfocado en el cuidado de la piel, el control antiparasitario y los hábitos que ayudan al bienestar cotidiano.',
    approach:
      'Conocer el entorno de cada mascota y orientar a su familia sobre cuidados que puedan mantener en casa.',
  },
] as const;

export const demoOpinions = [
  {
    name: 'María José Centeno',
    companion: 'Canela · Perro',
    text: 'Nos explicaron cada paso del tratamiento y pudimos revisar la receta y vacunas sin perder ningún papel.',
  },
  {
    name: 'Luis Fernando Salgado',
    companion: 'Michi · Gato',
    text: 'El horario de citas se respeta con puntualidad y la atención hacia nuestro gato fue muy tranquila.',
  },
  {
    name: 'Andrea Carolina Ruiz',
    companion: 'Copo · Conejo',
    text: 'Contar con la farmacia en el mismo lugar y un trato tan ordenado transmite mucha confianza.',
  },
] as const;

export const proposedInstitution = {
  mission:
    'Ofrecer atención veterinaria integral y acceso ordenado a farmacia clínica en Chinandega, respaldados por expedientes claros, criterios médicos responsables y un trato cercano hacia cada propietario y su mascota.',
  vision:
    'Consolidarnos en Chinandega como una clínica veterinaria referente por su organización operativa, ética profesional y compromiso continuo con el bienestar animal.',
};
