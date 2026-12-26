# Recursos ilustrativos de fase 2

Generados el 12/12/2026 con la herramienta integrada `image_gen`, una llamada por recurso. No se utilizó API/CLI con claves. Los nueve originales se copiaron al espacio de trabajo en `.asset-sources/` (ignorado por Git); las variantes finales están en `apps/web/public/assets/images/`. `scripts/prepare-public-assets.mjs` genera WebP, preview y manifiesto con dimensiones/bytes/SHA-256 en `PUBLIC_ASSETS.json`. Ninguna imagen representa pacientes, personal o instalaciones reales.

Se intentó recuperar las nueve imágenes de la plantilla P01: los enlaces Google devolvieron errores de red o contenido que no era una imagen. No se usaron en el portal. Los archivos originales del ZIP permanecen intactos. Los recursos generados son reemplazos ilustrativos del prototipo, no pruebas de instalaciones ni credenciales.

## Prompts finales

### hero-dog

Create a photorealistic editorial photograph for a veterinary clinic homepage hero, wide landscape 3:2. A relaxed golden retriever lying on a veterinary examination table, looking toward camera, body on the right half of the composition. A veterinarian's hands gently reassuring the dog, no procedure or instruments. Warm daylight, calm real modern clinic, charcoal and warm off-white background, subtle orange accent. Left 45 percent is a softly blurred dark charcoal clinical room with ample negative space for white headline added in HTML. Natural anatomy, premium documentary photography, believable fur, no text, no logo, no watermark. This is an illustrative image for an academic prototype, not an actual clinic.

Para los ocho prompts siguientes se añadió exactamente este sufijo común:

> Photorealistic, restrained premium documentary photography for Clínica Veterinaria El Flaco academic prototype. Image is clearly illustrative, no text, no watermark, no collage.

### hero-cat

Wide landscape 3:2 editorial veterinary photograph. A relaxed gray tabby cat on a warm ivory examination table on right half, veterinarian hand gently stroking the cat, quiet clinic background with soft warm daylight. Left 45% dark softly blurred charcoal clinical room, negative space for white HTML heading. Natural anatomy, no tools or procedures.

### hero-rabbit

Wide landscape 3:2 editorial veterinary photograph. A healthy small cream rabbit with tan ears sitting on a folded towel on a clinic examination table at right side, friendly veterinarian hands nearby, quiet modern clinic, warm natural light. Left half softly blurred dark charcoal background, empty for white HTML heading. Accurate rabbit anatomy, peaceful.

### care-guinea-pig

Square editorial veterinary photograph. A healthy tricolor guinea pig resting on a folded sage cotton towel, veterinarian hands gently supporting the animal during a calm wellness visit. Clean warm off-white clinic, soft daylight, natural realistic anatomy, close framing and visible animal face.

### vet-javier

Portrait 4:5 editorial photograph of a fictional Nicaraguan male veterinarian about 40, brown skin, short dark hair, friendly relaxed expression, dark charcoal scrub shirt with small orange piping, no insignia, standing with arms loosely crossed in bright warm off-white veterinary clinic. Head and upper torso, natural candid look, subtle background blur, realistic hands and anatomy.

### vet-sofia

Portrait 4:5 editorial photograph of a fictional Nicaraguan female veterinarian about 35, medium brown skin, dark wavy shoulder length hair, friendly thoughtful expression, white lab coat over charcoal scrubs, standing by a softly blurred clinical laboratory bench in warm off-white clinic. Head and upper torso, arms relaxed, natural daylight, realistic hands and anatomy.

### vet-roberto

Portrait 4:5 editorial photograph of a fictional Nicaraguan male veterinarian about 45, medium brown skin, short black hair with a little gray, neatly trimmed beard, friendly confident expression, dark charcoal scrubs, standing in a bright warm off-white veterinary treatment room. Head and upper torso, hands loosely clasped, natural soft daylight, accurate anatomy.

### vet-camila

Portrait 4:5 editorial photograph of a fictional Nicaraguan female veterinarian about 30, tan skin, dark hair in a low ponytail, friendly calm expression, charcoal scrubs with subtle orange detail, gently holding a relaxed tabby cat in a warm off-white veterinary consulting room. Head and upper torso, natural soft daylight, accurate anatomy.

### clinic

Wide landscape 3:2 architectural editorial photograph of a fictional modest modern veterinary reception in Nicaragua, warm off-white walls, charcoal counter, small orange upholstered bench, natural daylight, clean and welcoming, a leafy plant. Eye level realistic materials, no people, no signage, no logos, no text. Not a luxury hospital.

## Reproducción local

`node scripts/prepare-public-assets.mjs` usa los PNG de `.asset-sources`. Puede recibir una carpeta como primer argumento, con los mismos nueve nombres `.png`. La aplicación y su compilación solo necesitan los WebP finales, ya incluidos. No vuelven a generar imágenes ni acceden a servicios externos. El preview de preparación queda en `%TEMP%/el-flaco-phase2-assets.png`.

Las versiones grandes de hero son de 1536 px, retratos de 1024 px y otras imágenes de 1280 px; cada recurso tiene también una variante de 640 px. `social-preview.webp` es un recorte 1200×630 del hero de perro. Preparación con Sharp: cambio de tamaño/formato y compresión; no se alteró el contenido de las imágenes generadas.
