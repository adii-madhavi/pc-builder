import assert from 'node:assert/strict';
import { summarizeBuild } from '../lib/build-utils.ts';
const part=(type,specs={},extra={})=>({_id:type,type,brand:'test',model:type,price:100,specs,...extra});
const good={cpu:part('cpu',{socket:'AM5'},{tdp:100}), motherboard:part('motherboard',{socket:'AM5',formFactor:'ATX',ramType:'DDR5',ramSlots:4,m2Slots:2,sataPorts:2}), gpu:part('gpu',{length:300},{power:200}), ram:Array(2).fill(part('ram',{type:'DDR5'})), storage:[part('storage',{interface:'NVMe',type:'SSD'})], psu:part('psu',{wattage:750,size:'ATX'}), cooler:part('cooler',{kind:'air',height:155,sockets:['AM5']}),case:part('case',{supports:['ATX'],maxGpuLength:320,maxCoolerHeight:160,maxRadiator:240,driveBays:1})};
const ok=summarizeBuild(good);
assert.deepEqual(ok.compatibility.errors,[]);
assert.deepEqual(ok.compatibility.warnings,[]);
assert.equal(ok.totalCost,900);
assert.equal(ok.estimatedWatts,367);
assert.equal(ok.recommendedWatts,459);
const rules=[
 [{cpu:part('cpu',{socket:'AM4'})},'sockets'],
 [{ram:[part('ram',{type:'DDR4'})]},'RAM type'],
 [{gpu:part('gpu',{length:321})},'GPU is too long'],
 [{cooler:part('cooler',{kind:'air',height:161,sockets:['AM5']})},'Cooler is too tall'],
 [{cooler:part('cooler',{kind:'aio',radiator:360,sockets:['AM5']})},'radiators'],
 [{cooler:part('cooler',{sockets:['AM4']})},'Cooler does not support'],
 [{case:part('case',{supports:['ITX']})},'motherboard'],
 [{ram:Array(5).fill(good.ram[0])},'RAM slots'],
 [{storage:Array(3).fill(good.storage[0])},'M.2 slots'],
 [{storage:Array(3).fill(part('storage',{interface:'SATA',type:'HDD'}))},'SATA ports'],
 [{storage:Array(2).fill(part('storage',{interface:'SATA',type:'HDD'}))},'drive bays'],
 [{psu:part('psu',{wattage:400})},'Power supply'],
];
for(const [patch,message] of rules){const result=summarizeBuild({...good,...patch});assert.equal(result.compatibility.isCompatible,false,message);assert.ok(result.compatibility.errors.some(e=>e.includes(message)),message);}
assert.equal(summarizeBuild({}).compatibility.warnings.length,8);
assert.match(summarizeBuild({...good,ram:[good.ram[0]]}).compatibility.warnings.join(' '),/dual-channel/);
console.log('PASS: complete build, cost, power, 12 incompatibility rules, missing parts and RAM warnings.');
