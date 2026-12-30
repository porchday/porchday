import {it,expect} from 'vitest';
import {build} from 'esbuild';
import {chromium} from 'playwright';
it('keeps photo and post targets distinct and preserves drafts across switching',async()=>{
 const browser=await chromium.launch();try{const page=await browser.newPage();const js=(await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{GalleryConversation}from'./apps/web/src/GalleryConversation';createRoot(document.getElementById('root')).render(<GalleryConversation postId="post" mediaId="media"/>);`,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,format:'iife',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'conversation-fixtures',setup(b){const mocks:Record<string,string>={
 './api':`export const get=async()=>({photo:{id:'photo',source_media_id:'media',source_post_id:'post',grants:[{}]}});export const message=e=>e.message;`,
 './vault':`export const useVault=()=>({member:{id:'member'},device:{id:'device'}});`,
 './photo-record':`export const openPhoto=async()=>({});`,
 './PhotoInteractions':`import React from 'react';export const PhotoInteractions=({photo})=><section><span>Photo target: {photo.id}</span><textarea aria-label="Photo comment"/></section>;`,
 './PostConversation':`import React from 'react';export const PostConversation=({postId})=><section><span>Post target: {postId}</span><textarea aria-label="Post comment"/></section>;`
 };b.onResolve({filter:/^\.\/(api|vault|photo-record|PhotoInteractions|PostConversation)$/},a=>({path:a.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:mocks[a.path],loader:'tsx',resolveDir:process.cwd()}));}}]})).outputFiles[0].text;
 await page.setContent('<div id="root"></div>');await page.addScriptTag({content:js});await page.getByText('Photo target: photo').waitFor();await page.getByLabel('Photo comment').fill('Photo draft');await page.getByRole('button',{name:'Whole post'}).click();await page.getByText('Post target: post').waitFor();expect(await page.getByLabel('Photo comment').isVisible()).toBe(false);await page.getByLabel('Post comment').fill('Post draft');await page.getByRole('button',{name:'This photo'}).click();expect(await page.getByLabel('Photo comment').inputValue()).toBe('Photo draft');await page.getByRole('button',{name:'Whole post'}).click();expect(await page.getByLabel('Post comment').inputValue()).toBe('Post draft');
 }finally{await browser.close();}
},30000);
