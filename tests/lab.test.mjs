import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoard,runCommand} from '../assets/lab/model.mjs';
const run=(s,c)=>runCommand(s,c);
test('configuration prerequisites and readonly GPIO cannot be bypassed',()=>{
 const s=createBoard();
 assert.equal(run(s,'program fpga logic.bit').kind,'error');
 assert.equal(run(s,'gpio write PB7 high').kind,'error');
 run(s,'flash mcu controller.bin');
 assert.equal(run(s,'program fpga logic.bit').kind,'error');
 assert.equal(run(s,'gpio write PB8 high').kind,'error');
 assert.equal(run(s,'program fpga wrong.bit').kind,'error');
 assert.equal(s.configured,false);
});
test('measurements, enable, power-good and volatile configuration are consistent',()=>{
 const s=createBoard();
 assert.match(run(s,'measure TP1').text,/3.300 V/);
 assert.match(run(s,'measure TP2').text,/0.000 V/);
 run(s,'flash mcu controller.bin');
 run(s,'gpio write PA5 high');assert.equal(s.enabled,false);
 run(s,'gpio write PB7 high');
 for(const [point,volts] of [['TP2','1.200'],['TP3','1.800'],['TP4','3.300'],['TP5','3.300']]) assert.ok(run(s,`measure ${point}`).text.includes(volts));
 assert.match(run(s,'gpio read PB8').text,/HIGH/);
 run(s,'program fpga logic.bit');run(s,'test link');assert.equal(s.link,true);
 run(s,'gpio write PB7 low');assert.equal(s.configured,false);assert.equal(s.link,false);
 assert.match(run(s,'gpio read PB8').text,/LOW/);
});
test('runtime-only fix fails the reboot regression; durable evidenced fix passes',()=>{
 const s=createBoard();run(s,'flash mcu controller.bin');run(s,'program fpga logic.bit');
 run(s,'measure TP2');run(s,'gpio read PB7');run(s,'gpio write PB7 high');
 run(s,'program fpga logic.bit');run(s,'test link');
 assert.equal(run(s,'test regression').kind,'error');assert.equal(s.enabled,false);
 run(s,'startup set PB7 high');assert.equal(s.enabled,false,'saved policy does not alter current state');
 run(s,'reboot mcu');assert.equal(s.enabled,true);assert.equal(s.configured,false);
 run(s,'program fpga logic.bit');run(s,'test link');
 assert.match(run(s,'test regression').text,/VALIDATION COMPLETE/);assert.equal(s.verified,true);
 run(s,'gpio write PB7 low');assert.equal(s.verified,false);
});
test('shortcuts cannot close a case without diagnosis evidence; recovery is possible',()=>{
 const s=createBoard();run(s,'flash mcu controller.bin');run(s,'startup set PB7 high');run(s,'reboot mcu');run(s,'program fpga logic.bit');run(s,'test link');
 assert.match(run(s,'test regression').text,/evidence incomplete/);assert.equal(s.verified,false);
 run(s,'gpio write PB7 low');run(s,'measure TP2');run(s,'gpio read PB7');run(s,'gpio write PB7 high');run(s,'program fpga logic.bit');run(s,'test link');run(s,'test regression');assert.equal(s.verified,true);
});
test('bad commands are inert, input is normalized, fresh case clears state',()=>{
 const s=createBoard(),before=structuredClone(s);
 for(const c of ['<script>alert(1)</script>','gpio write PB7 high; reboot mcu','measure TP2 extra','rm -rf /','startup set PB7 maybe']) assert.equal(run(s,c).kind,'error');
 assert.deepEqual(s,before);
 run(s,'  FLASH   MCU Controller.bin ');assert.equal(s.mcu,true);
 assert.deepEqual(createBoard(),before);
});
test('reflash and reboot preserve saved policy but invalidate volatile configuration',()=>{
 const s=createBoard();run(s,'flash mcu controller.bin');run(s,'startup set PB7 high');run(s,'reboot mcu');run(s,'program fpga logic.bit');
 run(s,'flash mcu controller.bin');assert.equal(s.enabled,true);assert.equal(s.startup,true);assert.equal(s.configured,false);
});
test('mixed command sequences preserve power and completion invariants',()=>{
 const commands=['flash mcu controller.bin','program fpga logic.bit','gpio write PB7 high','gpio write PB7 low','startup set PB7 high','startup set PB7 low','reboot mcu','test link','test regression','measure TP2','gpio read PB7'];
 let seed=91;
 for(let trial=0;trial<40;trial++){
  const s=createBoard();
  for(let i=0;i<100;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   run(s,commands[seed%commands.length]);
   assert.ok(!s.configured || (s.enabled && s.mcu));
   assert.ok(!s.link || s.configured);
   assert.ok(!s.verified || (s.link && s.startup));
  }
 }
});
