import test from 'node:test';
import assert from 'node:assert/strict';
import {ONBOARDING_MAX_BYTES,selectOnboardingFiles,onboardingFileError} from '../../src/lib/portal/onboarding-files.mjs';

const file=(name,size=10)=>({name,size});

test('one byte over 25 MiB is excluded with a specific file name and exact size, while both valid files remain selected',()=>{
 const exact=file('exact.pdf',ONBOARDING_MAX_BYTES),tooLarge=file('te-groot.pdf',ONBOARDING_MAX_BYTES+1),small=file('klein.txt');
 const {accepted,rejected}=selectOnboardingFiles([exact,tooLarge,small],0);
 assert.deepEqual(accepted,[exact,small]);
 assert.deepEqual(rejected.map(x=>x.name),['te-groot.pdf']);
 assert.match(rejected[0].reason,/te groot/);
 assert.match(rejected[0].reason,/26\.214\.401 bytes/);
 assert.match(rejected[0].reason,/25 MiB \(26\.214\.400 bytes\)/);
});

test('empty, invalid type and long name get distinct reasons',()=>{
 const {accepted,rejected}=selectOnboardingFiles([file('leeg.txt',0),file('test.exe'),file('a'.repeat(120)+'.pdf'),file('foto.JPG')],0);
 assert.deepEqual(accepted,[file('foto.JPG')]);
 assert.match(rejected[0].reason,/leeg/);
 assert.match(rejected[1].reason,/Bestandstype/);
 assert.match(rejected[2].reason,/bestandsnaam/);
});

test('invalid files do not consume the remaining dossier slot; count limit gets its own reason',()=>{
 const invalid=file('groot.png',ONBOARDING_MAX_BYTES+100),valid=file('ok.pdf'),overflow=file('extra.pdf');
 const {accepted,rejected}=selectOnboardingFiles([invalid,valid,overflow],19);
 assert.deepEqual(accepted,[valid]);
 assert.deepEqual(rejected.map(x=>x.name),['groot.png','extra.pdf']);
 assert.match(rejected[1].reason,/maximum van 20 documenten/);
});

test('subsequent valid selection has no rejection, minimum and maximum size accepted',()=>{
 assert.equal(onboardingFileError(file('min.txt',1)),'');
 assert.equal(onboardingFileError(file('max.txt',ONBOARDING_MAX_BYTES)),'');
 assert.deepEqual(selectOnboardingFiles([file('nieuw.txt')],2).rejected,[]);
});
