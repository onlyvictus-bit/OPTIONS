import {build} from 'esbuild';
import {readFileSync, writeFileSync} from 'node:fs';
const bundle = await build({entryPoints:['dhan/view.ts'],bundle:true,platform:'browser',write:false,minify:true,target:'es2022',legalComments:'inline'});
const js = bundle.outputFiles[0]!.text.replaceAll('</script','<\\/script');
writeFileSync('dhan-replay.html',readFileSync('dhan/view.html','utf8').replace('/*BUNDLE*/',()=>js));
