import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('one automatic production trigger and manual-only recovery hook',()=>{
 const rules=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8')).git.deploymentEnabled;
 assert.deepEqual(rules,{'*':false,main:true});
 const workflow=readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.match(workflow,/^  workflow_dispatch:/m);
 assert.doesNotMatch(workflow,/^  push:/m);
});
