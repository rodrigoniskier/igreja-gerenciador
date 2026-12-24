import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProfile, textColor} from '../src/utils/profile.js';
import {makeVerifier,verifyPassword} from '../src/utils/localAuth.js';
test('normalizes visual profile without allowing arbitrary CSS or remote images',()=>{
  const p=normalizeProfile({nome:' Igreja Teste ',primary:'javascript:alert(1)',secondary:'#ffffff',logo:'https://invalid.example/p.png',banner:'data:image/svg+xml;base64,abc',layout:'invalid',gmail:' fake@example.com '});
  assert.equal(p.nome,'Igreja Teste');assert.equal(p.primary,'#235d69');assert.equal(p.logo,'');assert.equal(p.banner,'');assert.equal(p.layout,'sidebar');assert.equal(p.gmail,'fake@example.com');assert.equal(textColor(p.secondary),'#000000');assert.equal(textColor('#000000'),'#ffffff');
});
test('password verifier uses distinct random salts, rejects incorrect password and malformed record',async()=>{
  const one=await makeVerifier('test-passphrase-01');const two=await makeVerifier('test-passphrase-01');
  assert.notEqual(one.salt,two.salt);assert.notEqual(one.hash,two.hash);
  assert.equal(await verifyPassword('test-passphrase-01',one),true);
  assert.equal(await verifyPassword('incorrect-passphrase',one),false);
  assert.equal(await verifyPassword('test-passphrase-01',{v:2,salt:'x',hash:'y'}),false);
});
