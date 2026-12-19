import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
test('keyboard skip link and gallery focus restoration',async({page})=>{
await page.goto(origin+'/');await page.keyboard.press('Tab');const skip=page.locator('a.sr-only').first();await expect(skip).toBeFocused();await page.keyboard.press('Enter');await expect(page.locator('main')).toBeVisible();
await page.goto(origin+'/over-nvo/');const opener=page.locator('[data-index]').first();await opener.focus();await page.keyboard.press('Enter');await expect(page.locator('dialog')).toBeVisible();await page.keyboard.press('ArrowRight');await expect(page.locator('[data-count]')).toHaveText('2 / 6');await page.keyboard.press('Escape');await expect(page.locator('dialog')).not.toBeVisible();await expect(opener).toBeFocused();
});
test('mobile menu keyboard and reduced motion',async({browser})=>{
const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce'});const page=await context.newPage();await page.goto(origin+'/');const menu=page.locator('#menu-toggle');await menu.focus();await page.keyboard.press('Enter');await expect(menu).toHaveAttribute('aria-expanded','true');await page.keyboard.press('Escape');await expect(menu).toHaveAttribute('aria-expanded','false');await expect(menu).toBeFocused();expect(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');await context.close();
});
