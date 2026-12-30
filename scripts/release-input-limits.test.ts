import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,appendFileSync,rmSync,realpathSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assembleReleaseAssets} from './release-assets.ts';
import {verifyReleaseUploadInputs} from './release-upload-inputs.ts';
import {MAX_RELEASE_INPUT_BYTES} from './release-input-limits.ts';
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
it('assembles and verifies exactly 128 MiB, rejects one extra byte before publication or upload',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'porchday-release-limit-')));
 try{
  expect(MAX_RELEASE_INPUT_BYTES).toBe(128*1024*1024);
  const candidate=join(root,'candidate'),bundle=join(root,'bundle'),output=join(root,'output');
  mkdirSync(candidate,{mode:0o700});mkdirSync(join(candidate,'assets'),{mode:0o700});mkdirSync(bundle,{mode:0o700});
  const files:Record<string,string>={},block=Buffer.alloc(25*1024*1024,65);
  for(let i=0;i<5;i++){const name=`assets/retained-${i}.js`;writeFileSync(join(candidate,name),block,{mode:0o600});files[name]=hash(block);}
  const tail=Buffer.alloc(3*1024*1024,66),tailName='assets/current.js';writeFileSync(join(candidate,tailName),tail,{mode:0o600});files[tailName]=hash(tail);
  const build={directory:candidate,source:'a'.repeat(40),files};
  const assembled=assembleReleaseAssets({candidate:build,retained:[]},output);expect(assembled.totalBytes).toBe(MAX_RELEASE_INPUT_BYTES);
  const bundleFiles:Record<string,string>={};for(const name of ['index.js','index.js.map']){writeFileSync(join(bundle,name),'{}',{mode:0o600});bundleFiles[name]=hash(Buffer.from('{}'));}
  const config={main:join(bundle,'index.js'),upload_source_maps:true,find_additional_modules:false,assets:{directory:output}};
  const inputs={bundle:{directory:bundle,entry:'index.js' as const,files:bundleFiles},assets:{directory:output,files:assembled.files}};
  expect(verifyReleaseUploadInputs(config,inputs).assets?.totalBytes).toBe(MAX_RELEASE_INPUT_BYTES);
  const tooLarge=Buffer.concat([tail,Buffer.from('!')]);
  appendFileSync(join(candidate,tailName),'!');files[tailName]=hash(tooLarge);
  expect(()=>assembleReleaseAssets({candidate:build,retained:[]},join(root,'rejected'))).toThrow('ASSET_PACKAGE_TOO_LARGE');expect(existsSync(join(root,'rejected'))).toBe(false);
  appendFileSync(join(output,tailName),'!');inputs.assets.files[tailName]=hash(tooLarge);
  expect(()=>verifyReleaseUploadInputs(config,inputs)).toThrow('UPLOAD_INPUTS_LIMIT');
 }finally{rmSync(root,{recursive:true,force:true});}
});
