// Isolated component harness. No credentials, remote storage, or production writes.
import { build } from "esbuild";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
const mocks = {
  "@/app/admin/settings/actions": `export async function savePdfUploadSettings(form){window.settingsSaved=Number(form.get("pdf_upload_limit_mb"));return {success:"PDF upload limit updated to "+window.settingsSaved+" MB."};}`,
  "next/image": `import React from 'react';export default function Image({fill,unoptimized,priority,...props}){return React.createElement('img',{...props,style:fill?{position:'absolute',width:'100%',height:'100%'}:undefined});}`,
  "next/link": `import React from 'react';export default function Link(props){return React.createElement('a',props);}`,
  "next/navigation": `export const useRouter=()=>({push(){},refresh(){}});`,
  "@/app/admin/notes/actions": `export async function saveNote(form){if(window.failSave)return {error:'Simulated save failure',safeToCleanup:true};window.saved=Object.fromEntries(form);return {success:'Note saved successfully.'};}`,
  "@/utils/supabase/client": `export function createClient(){return {storage:{from(bucket){return {async upload(path,file){window.uploads.push({bucket,path,file});if(window.failUploadAt===window.uploads.length)return {error:{message:'Test upload failure'}};return {error:null};},async remove(paths){window.removals.push({bucket,paths});return {error:null};},async download(){return window.existingPdf?{data:window.existingPdf,error:null}:{error:{message:'Reselect test PDF'}};}}}}};}`,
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
              /^(next\/|@\/app\/admin\/(notes|settings)\/actions|@\/utils\/supabase\/client)/,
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
