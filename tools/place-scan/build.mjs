// Serve OCR from this site's origin. Load only LSTM builds and compact models.
import {copyFileSync, mkdirSync} from "node:fs";
const target=new URL("../../data/place-ocr/",import.meta.url);
mkdirSync(target,{recursive:true});
function copy(path,file=path.split("/").pop()){
  copyFileSync(new URL("node_modules/"+path,import.meta.url),new URL(file,target));
}
for(const file of ["tesseract.esm.min.js","worker.min.js","worker.min.js.LICENSE.txt","tesseract.min.js.LICENSE.txt"])
  copy("tesseract.js/dist/"+file);
for(const feature of ["","simd-","relaxedsimd-"])
  copy("tesseract.js-core/tesseract-core-"+feature+"lstm.wasm.js");
for(const lang of ["jpn","chi_tra","eng"])
  copy("@tesseract.js-data/"+lang+"/4.0.0_best_int/"+lang+".traineddata.gz");
copy("tesseract.js/LICENSE.md","tesseract.js.LICENSE.txt");
copy("tesseract.js-core/LICENSE","tesseract.js-core.LICENSE.txt");
