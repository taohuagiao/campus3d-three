import './net-lobby.css';

const reasons={
  wrong:'密码错误，请重新输入',locked:'这是私人房间，请输入密码',
  full:'房间人数已满',expired:'私人房间已失效，请重新创建',
  exists:'房间已存在，请改用加入或更换房间号',invalid:'请输入 6 至 64 位密码',
  upgrade:'联机服务需要升级后才能使用私人房间'
};

function place(peer,campus){
  if(peer.mode!=='walk')return {fly:'自由飞行',overview:'鸟瞰校园'}[peer.mode]??'同步中';
  let best=Infinity,label='校园道路';
  for(const item of campus.items){
    const {min,max}=item.box;
    const gap=Math.hypot(Math.max(0,min.x-peer.x,peer.x-max.x),Math.max(0,min.z-peer.z,peer.z-max.z));
    if(gap<best && gap<35){
      best=gap;
      label=item.name+(gap>0?'附近':'');
    }
  }
  return label;
}

export function mountLobby(net,controls,campus,stopTour){
  const dialog=document.createElement('dialog');
  dialog.id='net-lobby';
  dialog.setAttribute('aria-label','联机大厅');
  dialog.innerHTML=`
    <header><strong>联机大厅</strong><button data-close aria-label="关闭">×</button></header>
    <div class="room-line"><b data-status></b><button data-retry>重试</button><button data-copy>复制邀请链接</button></div>
    <div class="identity"><input aria-label="昵称" maxlength="16" placeholder="昵称" data-name>
      <button data-save>保存昵称</button></div>
    <label><input type="checkbox" data-allow>允许同房间玩家前往我身边或跟随我</label>
    <form><div><input aria-label="房间号" data-room required maxlength="24" pattern="[a-zA-Z0-9_\\-]{1,24}" title="1 至 24 位字母、数字、下划线或短横线" placeholder="房间号">
      <input aria-label="房间密码" data-password type="password" minlength="6" maxlength="64" autocomplete="off" placeholder="密码（可选）"></div>
      <small>创建时填写密码即为私人房间。邀请链接不包含密码。</small>
      <div><button class="primary" type="submit">加入房间</button><button type="submit" data-create>创建房间</button><button type="button" data-main>公共大厅</button></div>
    </form>
    <p role="status"></p>
    <div class="list-head"><b data-count></b><button data-map>校园地图 ↗</button></div>
    <section></section>`;
  document.body.append(dialog);
  const $=key=>dialog.querySelector(key);
  const note=msg=>{$('p').textContent=msg};
  const list=$('section'),room=$('[data-room]'),password=$('[data-password]');
  const rows=new Map();
  const cancel=document.createElement('button');
  cancel.id='net-cancel';
  cancel.hidden=true;
  document.body.append(cancel);
  let following=null,timer;
  function stop(){
    following=null;
    controls.followTarget=null;
    cancel.hidden=true;
  }
  cancel.onclick=stop;
  function visit(peer,follow){
    stopTour();
    if(!controls.visitPlayer(peer)){
      note('附近没有可通行的同层落点，请让对方移至开阔处');
      return;
    }
    stop();
    if(follow){
      following=peer.id;
      controls.followTarget=peer;
      cancel.textContent='停止跟随 · '+peer.name;
      cancel.hidden=false;
    }
    dialog.close();
  }
  function refresh(){
    if(!dialog.open&&!following)return;
    const peers=net.roster();
    if(following){
      const target=peers.find(p=>p.id===following);
      if(!controls.followTarget||!target?.allowVisit||target.mode!=='walk')stop();
      else controls.followTarget=target;
    }
    if(!dialog.open)return;
    const online=net.connected;
    $('[data-status]').textContent=net.room+' · '+(online?(net.locked?'私人房间':'公共房间')+(net.rtt==null?'':' · '+Math.round(net.rtt)+' ms'):net.denied?'未加入':net.offline?'离线重试中':'连接中');
    $('[data-copy]').hidden=!online;
    $('[data-retry]').hidden=online||!!net.denied;
    $('[data-count]').textContent='在线玩家 · '+(online?peers.length+1:0)+' / 64';
    const active=new Set(peers.map(p=>p.id));
    for(const [id,row] of rows)if(!active.has(id)){row.remove();rows.delete(id)}
    for(const peer of peers){
      let row=rows.get(peer.id);
      if(!row){
        row=document.createElement('div');
        row.innerHTML='<span><b></b><small></small></span><button>前往</button><button>跟随</button>';
        rows.set(peer.id,row);
        list.append(row);
      }
      row.querySelector('b').textContent=peer.name;
      const distance=Math.round(Math.hypot(peer.x-controls.camera.position.x,peer.z-controls.camera.position.z));
      row.querySelector('small').textContent=place(peer,campus)+(peer.mode==='walk'&&controls.mode==='walk'?' · '+distance+' 米':'')+(peer.allowVisit?'':' · 未开放');
      row.querySelectorAll('button').forEach((btn,i)=>{
        btn.disabled=!peer.allowVisit||peer.mode!=='walk';
        btn.onclick=()=>visit(peer,i===1);
      });
    }
    list.dataset.empty=online?'还没有其他玩家，复制链接邀请朋友加入':'单人漫游仍可使用';
  }
  function show(){
    controls.keys.clear();
    $('[data-name]').value=net.name;
    $('[data-allow]').checked=net.allowVisit;
    room.value=net.room;
    note(reasons[net.denied]??'');
    if(!dialog.open)dialog.showModal();
    refresh();
  }
  function profile(){
    net.profile($('[data-name]').value,$('[data-allow]').checked);
    $('[data-name]').value=net.name;
    note('昵称已保存');
  }
  $('[data-save]').onclick=profile;
  $('[data-allow]').onchange=e=>{
    net.profile(net.name,e.target.checked);
    note(e.target.checked?'已开放前往和跟随':'已关闭前往和跟随');
  };
  $('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.onclose=()=>{password.value=''};
  $('[data-map]').onclick=()=>{dialog.close();document.querySelector('#map').click()};
  $('[data-retry]').onclick=()=>net.retry();
  $('[data-main]').onclick=()=>{password.value='';room.value='main';$('form').requestSubmit()};
  $('form').onsubmit=e=>{
    e.preventDefault();
    profile();
    const create=e.submitter?.hasAttribute('data-create')??false;
    if(net.connected&&room.value===net.room){note('你已在此房间');return}
    note('正在加入…');
    net.join(room.value,password.value,create);
    password.value='';
    refresh();
  };
  function invite(url=new URL(location.href)){
    url.searchParams.set('room',net.room);
    if(net.locked)url.searchParams.set('locked','1');
    else url.searchParams.delete('locked');
    return url;
  }
  $('[data-copy]').onclick=async()=>{
    const link=invite(new URL(location.pathname,location.origin)).href;
    try{await navigator.clipboard.writeText(link);note('已复制邀请链接')}
    catch{note(link)}
  };
  net.on('panel',show);
  net.on('denied',show);
  net.on('open',()=>{
    if(net.room!=='main'||location.search.includes('room='))history.replaceState(history.state,'',invite());
    note('已加入 '+net.room);
    refresh();
  });
  net.on('close',()=>{stop();note('');refresh()});
  timer=setInterval(refresh,180);
  net.on('dispose',()=>{clearInterval(timer);stop();dialog.remove();cancel.remove()});
  return dialog;
}
