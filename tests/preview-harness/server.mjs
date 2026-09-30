// Isolated component harness. No credentials, remote storage, or production writes.
import { build } from "esbuild";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
const mocks = {
  "@/app/creator/payouts/actions": `export async function savePayoutMethod(_,form){return {success:'Preference and terms saved for '+form.get('method')}};export async function onboardBeneficiary(){return {success:'Beneficiary submitted.'}};export async function refreshBeneficiary(){return {success:'Verification status refreshed.'}}`,
  "@/app/admin/payouts/actions": `export async function manageCreatorPayout(){return {success:'Policy saved.'}}`,
  "@/app/creator/actions": `export async function saveCreatorProfile(_,form){window.creatorApplication=Object.fromEntries(form);return {success:'Application submitted for review.'}}`,
  "@/app/admin/creators/actions": `export async function reviewCreator(_,form){window.creatorReview=Object.fromEntries(form);return {success:'Creator status updated.'}};export const reviewCreatorNote=reviewCreator;`,
  "@/app/login/actions": `import {passwordError,validEmail} from '@/lib/auth-input';
  export async function signOut(){window.location.href='/login';}
  export async function signIn(_,f){window.authSubmission={mode:'signin',next:f.get('next')};window.location.href=f.get('next')||'/library';return {};}
  export async function signUp(_,f){const error=passwordError(f.get('password'),f.get('confirmPassword'));if(error)return {error};window.authSubmission={mode:'signup',next:f.get('next')};return {success:'Check your email to verify your account.'};}
  export async function forgotPassword(){return {success:"If an account exists for this email, we've sent password reset instructions."};}
  export async function resetPassword(_,f){const error=passwordError(f.get('password'),f.get('confirmPassword'));return error?{error}:{success:'Your password has been updated.'};}
  export async function googleSignIn(_,f){window.authSubmission={mode:'google',next:f.get('next')};window.location.href=f.get('next')||'/library';return {};}`,

  "next/script": `import {useEffect} from 'react';export default function Script({onReady}){useEffect(()=>{onReady?.();},[]);return null;}`,
  "@/app/admin/settings/actions": `export async function savePdfUploadSettings(form){window.settingsSaved=Number(form.get("pdf_upload_limit_mb"));return {success:"PDF upload limit updated to "+window.settingsSaved+" MB."};}`,
  "next/image": `import React from 'react';export default function Image({fill,unoptimized,priority,...props}){return React.createElement('img',{...props,style:fill?{position:'absolute',width:'100%',height:'100%'}:undefined});}`,
  "next/link": `import React from 'react';export default function Link(props){return React.createElement('a',props);}`,
  "next/navigation": `export const usePathname=()=>location.pathname;export const useRouter=()=>({push(){},refresh(){}});`,
  "@/app/admin/notes/actions": `export async function saveNote(form){if(window.failSave)return {error:'Simulated save failure',safeToCleanup:true};window.saved=Object.fromEntries(form);return {success:'Note saved successfully.'};}`,
  "@/utils/supabase/client": `export function createClient(){return {from(table){return {select(columns){if(columns!==(table==='profiles'?'role':'status'))throw Error('Private navigation projection');return this;},eq(column,id){if(id!=='customer')throw Error('Missing own-user filter');return this;},async maybeSingle(){const state=new URLSearchParams(location.search).get('state')||'user';if(state==='error')return {data:null,error:{message:'Unavailable'}};return {data:table==='profiles'?{role:state.startsWith('admin')?'admin':state==='approved'?'creator':'user'}:state==='user'?null:{status:state==='admin'?'approved':state.replace('admin-','')}};}}},auth:{async getUser(){return {data:{user:window.testSignedIn?{id:"customer"}:null}};},onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};}},storage:{from(bucket){return {async upload(path,file){window.uploads.push({bucket,path,file});if(window.failUploadAt===window.uploads.length)return {error:{message:'Test upload failure'}};return {error:null};},async remove(paths){window.removals.push({bucket,paths});return {error:null};},async download(){return window.existingPdf?{data:window.existingPdf,error:null}:{error:{message:'Reselect test PDF'}};}}}}};}`,
};
const bundle = await build({
  entryPoints: ["tests/preview-harness/browser.tsx"],
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
  jsx: "automatic",
  define: {
    "process.env": "{}",
    "process.env.NODE_ENV": '"development"',
    "process.env.NEXT_PUBLIC_SUPABASE_URL": '"http://127.0.0.1:3111"',
  },
  plugins: [
    {
      name: "mocks",
      setup(b) {
        b.onResolve(
          {
            filter:
              /^(next\/|@\/app\/login\/actions|@\/app\/admin\/(notes|settings|creators|payouts)\/actions|@\/app\/creator\/(payouts\/)?actions|@\/utils\/supabase\/client)/,
          },
          (a) => (mocks[a.path] ? { path: a.path, namespace: "mock" } : null),
        );
        b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
          contents: mocks[a.path],
          loader: "js",
          resolveDir: process.cwd(),
        }));
      },
    },
  ],
});
const cssNames = (await readdir(".next/static/chunks")).filter((n) =>
  n.endsWith(".css"),
);
const css = (
  await Promise.all(
    cssNames.map((n) => readFile(path.join(".next/static/chunks", n), "utf8")),
  )
).join("\n");
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/bundle.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(bundle.outputFiles[0].text);
    }
    if (url.pathname === "/style.css") {
      res.setHeader("Content-Type", "text/css");
      return res.end(css);
    }
    if (url.pathname.startsWith("/pdfjs/")) {
      const relative = decodeURIComponent(url.pathname.slice("/pdfjs/".length));
      const base = path.resolve("public/pdfjs");
      const file = path.resolve(base, relative);
      if (!file.startsWith(base + path.sep)) {
        res.writeHead(403);
        return res.end();
      }
      res.setHeader(
        "Content-Type",
        file.endsWith(".mjs")
          ? "text/javascript"
          : file.endsWith(".wasm")
            ? "application/wasm"
            : "application/octet-stream",
      );
      return res.end(await readFile(file));
    }
    if (url.pathname.startsWith("/brand/")) {
      const filename = path.basename(url.pathname);
      res.setHeader(
        "Content-Type",
        filename.endsWith(".webp") ? "image/webp" : "image/png",
      );
      return res.end(await readFile(path.join("public/brand", filename)));
    }
    if (url.pathname.startsWith("/storage/")) {
      res.setHeader("Content-Type", "image/svg+xml");
      return res.end(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#e0e7ff"/></svg>',
      );
    }
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script type="module" src="/bundle.js"></script></body></html>',
    );
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(3111, "127.0.0.1", () =>
  console.log("Preview harness ready on 3111"),
);
