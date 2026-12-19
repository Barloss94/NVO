import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
const origin='http://127.0.0.1:4321';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('WCAG automated route audit '+viewport.width,async({browser})=>{
test.setTimeout(300000);
const context=await browser.newContext({viewport});
const page=await context.newPage();
const pending=['/','/diensten/','/diensten/bouw-infra/','/diensten/mobiliteit-evenementen/','/projecten/','/over-nvo/','/werken-bij/','/nieuws/','/contact/','/contact/algemeen/','/contact/project/','/contact/sollicitatie/','/privacy/'],seen=new Set(),findings=[];
while(pending.length){const path=pending.shift();if(seen.has(path))continue;seen.add(path);await page.goto(origin+path);await page.evaluate(()=>document.fonts.ready);
const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
findings.push({path,violations:result.violations,incomplete:result.incomplete});
for(const href of await page.locator('a[href]').evaluateAll(as=>as.map(a=>a.href))){const u=new URL(href);if(u.origin===origin&&/^\/(projecten|nieuws|werken-bij)\/.+/.test(u.pathname)&&!seen.has(u.pathname))pending.push(u.pathname);}
}
await fs.mkdir('test-results',{recursive:true});await fs.writeFile('test-results/axe-'+viewport.width+'.json',JSON.stringify(findings,null,2));
expect(seen.size).toBeGreaterThanOrEqual(37);
expect(findings.flatMap(f=>f.violations.map(v=>({path:f.path,id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)})))).toEqual([]);
await context.close();
});}
