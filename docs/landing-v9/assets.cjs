// Regenerate the offline texture payload with Node after replacing reference files.
const fs=require('node:fs')
const sources=['commons/exterior-2010-2400.jpg','site-gallery/594be76e421aa90d987ae05e.jpg','site-video/facade-2021-8.04.jpg']
fs.writeFileSync('materials.js','const localMaterials='+JSON.stringify(sources.map(file=>'data:image/jpeg;base64,'+fs.readFileSync('../landing/assets/'+file).toString('base64'))))
