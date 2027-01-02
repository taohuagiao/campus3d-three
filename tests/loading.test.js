import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduled,request,glb} from '../src/resources.js';

test('队列限流，传送后更新优先级且保留返回顺序',async()=>{
  let target=1,active=0,peak=0;
  const starts=[];
  const result=await scheduled([1,2,3,4],2,n=>Math.abs(n-target),async n=>{
    peak=Math.max(peak,++active);
    starts.push(n);
    await new Promise(resolve=>setTimeout(resolve,2));
    target=4;
    active--;
    return n;
  });
  assert.equal(peak,2);
  assert.deepEqual(starts,[1,2,4,3]);
  assert.deepEqual(result,[1,2,3,4]);
});

test('HTTP、网页回退和断网最多重试三次',async t=>{
  let count=0;
  t.mock.method(globalThis,'fetch',async()=>{
    if(++count===1)throw Error('offline');
    if(count===2)return new Response('',{status:503});
    if(count===3)return new Response('error',{headers:{'content-type':'text/html'}});
    return new Response('ok');
  });
  assert.equal(await request('test',r=>r.text(),{delay:1}),'ok');
  assert.equal(count,4);
});

test('超时中止读取，损坏的模型不交给解析器',async t=>{
  const f=t.mock.method(globalThis,'fetch',(_,options)=>new Promise((resolve,reject)=>{
    options.signal.onabort=()=>reject(Error('abort'));
  }));
  await assert.rejects(request('test',r=>r.text(),{timeout:5,retries:0}),/超时/);
  f.mock.mockImplementation(async()=>new Response('bad'));
  await assert.rejects(glb('bad.glb'),/GLB/);
  assert.equal(f.mock.callCount(),5);
});
