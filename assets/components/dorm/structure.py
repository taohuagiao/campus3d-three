"""Wing footprint, circulation openings, connector and dorm equipment."""
import math
from classroom import railing
from service import stairs,parapet
from balcony import unit,grille

def plate_grid(k,p):
    import subprocess
    from pathlib import Path
    labels=[str(f*100+j+1) for f in range(2,p['levels']+1)
            for j in range(sum(a['bays']-len(a['stairs']) for a in p['wings']))]
    rows=math.ceil(len(labels)/10)
    font=next(Path('/usr/share/fonts').rglob('NotoSans-Regular.ttf'))
    path=k.out/'textures/SignRooms.png'
    draw=' '.join(f"text {i%10*120+23},{i//10*48+36} '{s}'" for i,s in enumerate(labels))
    subprocess.run(['magick','-size',f'1200x{rows*48}','xc:#264b55','-font',str(font),
                    '-pointsize','32','-fill','white','-draw',draw,str(path)],check=True)
    k.material('SignRooms','ffffff',True)
    def plate(label,x,y,z):
        i=labels.index(label)
        o=k.box('Numbers.'+label,'SignRooms',x,y,z,.41,.034,.164,r=0)
        o.data=o.data.copy()
        for pt in o.data.uv_layers.active.data:
            u,v=pt.uv
            pt.uv=((i%10+.98-.96*u)/10,1-(i//10+.98-.96*v)/rows)
    k.plate=plate

def plumbing(k,x,y,z,h):
    k.box('Services.Pipe','pipe',x,y,z,.112,.112,h,sides=10)
    for j in range(math.ceil(h/2)):
        k.box('Services.Clip','frame',x,y,z+.22+j*1.92,.147,.147,.041,sides=8)
        k.box('Services.Anchor','steel',x,y+.08,z+.22+j*1.92,.045,.12,.04)

def deck(k,p,c,z,thickness,roof=False):
    b=k.box
    D=p['wingDepth']
    w=p['width']/c['bays']
    s=p['stair']
    y=D-p['corridor']
    for j in range(c['bays']):
        x=j*w
        def slab(l,r,a,d):
            if r>l and d>a:
                b('Roof.Slab' if roof else 'Deck.Floor','roof' if roof else 'floor',
                  x+(l+r)/2,(a+d)/2,z-thickness,r-l,d-a,thickness,r=0)
        if not roof and z>p['grade'] and j in c['stairs']:
            margin=w/2-s['flightWidth']
            slab(0,w,0,y-s['run']-s['landing'])
            slab(0,w,y,D)
            for a in [0,w-margin]:slab(a,a+margin,y-s['run']-s['landing'],y)
        else:
            l,r=p['endWidths']
            slab(0,w,0,D-max(c['endCut']))
            u=max(0,min(w,l-x))
            v=max(0,min(w,p['width']-r-x))
            for left,right,drop in [(0,u,c['endCut'][0]),(u,v,0),(v,w,c['endCut'][1])]:
                slab(left,right,D-max(c['endCut']),D-drop)


def stairwell(k,p,x,z,w,h,rise,f):
    s=p['stair']
    y=p['wingDepth']-p['corridor']
    a=s['flightWidth']
    b=k.box
    for u in [x-a-.075,x+a+.075]:
        b('Stairs.Cheek','tile',u,y/2,z,.15,y,h,r=0)
    if f<p['levels']-1:
        mark=len(k.made)
        stairs(k,0,0,z,rise,s)
        k.turn(mark,x+a,y)
    if f==0 or f==p['levels']-1:
        railing(k,x+(-a/2 if not f else a/2),y+.1,z,a,p)
    b('Stairs.Screen','tile',x-w*.14,.16,z,w*.67,.32,h,r=0)
    b('Stairs.Band','tile',x,.16,z,w,.34,.96,r=0)
    b('Stairs.Head','tile',x,.16,z+h-.38,w,.34,.38,r=0)
    b('Stairs.Guard','steel',x+w*.34,.16,z+1.12,w*.32,.065,.055)

def wing(k,p,c,zs,rng,room_offset):
    b=k.box
    W,D=p['width'],p['wingDepth']
    w=W/c['bays']
    gallery=p['corridor']
    start=len(k.made)
    for f,(z,top) in enumerate(zip(zs,zs[1:])):
        h=top-z-.22
        deck(k,p,c,z,.22 if f else z)
        number=room_offset
        for j in range(c['bays']):
            x=(j+.5)*w
            left,right=p['endWidths']
            cut=c['endCut'][0] if j*w<left else c['endCut'][1] if (j+1)*w>W-right else 0
            finish='tile' if f in (0,len(zs)-2) else 'brick'
            if j in c['stairs']:
                stairwell(k,p,x,z,w,h,top-z,f)
            elif f:
                number+=1
                if cut and j*w<=W-right<(j+1)*w:
                    b('Rooms.Return','tile',j*w,D-gallery-cut/2,z,.16,cut,h)
                if f+1 in p['balcony']['meshFloors']:
                    grille(k,x,.055,z,w-.35,h-.38)
                unit(k,x,z,w,h,p | dict(wingDepth=D-cut),rng,str((f+1)*100+number),j in p['equipment']['acBays'])
            else:
                grille(k,x,.21,z,w-.35,h)
                b('Base.Pier','tile',x,D-gallery,z,.43,.43,h)
            b('Frame.Lintel',finish,x,.12,z+h-.38,w,.32,.60,r=0)

            if j not in (0,c['bays']-1):b('Gallery.Light','lamp',x,D-cut-gallery*.55,z+h-.076,.31,.31,.076,sides=12)
            if j%p['equipment']['fireEvery']==2 and j not in c['stairs']:
                y=D-cut-gallery+.21
                if f:
                    b('Safety.Box','fire',x+.56,y,z+.93,.48,.22,.69)
                    b('Safety.Face','wash',x+.56,y+.118,z+.95,.44,.019,.65)
                    b('Safety.Extinguisher','fire',x+.56,y,z,.16,.16,.52,sides=10)
                    b('Safety.Valve','gasket',x+.56,y,z+.52,.18,.05,.068)
                    b('Safety.Meter','pipe',x+1.37,y,z+1.45,.39,.22,.56)
        for j in range(c['bays']+1):
            b('Frame.Post',finish,j*w,.15,z,.35,.38,h-.38)
        # The interior guard is interrupted by both bridge mouths.
        for lo,hi in p['guardSpans']:
            b('Frame.DeckEdge','tile',(lo+hi)/2,D-.018,z+h-.36,hi-lo,.082,.58,r=0)
            count=max(1,round((hi-lo)/4.35))
            for i in range(count+1):
                u=lo+i*(hi-lo)/count
                b('Gallery.Pier','tile',u,D-.14,z,.29,.29,h)
                b('Gallery.Beam','tile',u,D-gallery/2,z+h-.32,.29,gallery,.32)
            if f:railing(k,(lo+hi)/2,D-.12,z,hi-lo,p)
        for i,side in enumerate([0,W]):
            length=D-c['endCut'][i]
            if not f:
                for j in range(3):
                    mark=len(k.made)
                    grille(k,0,0,z,length/3-.26,h)
                    k.rotate(mark,side,(j+.5)*length/3,math.pi/2)
                    b('Base.EndPier','tile',side,j*length/3,z,.26,.26,h)
                b('Base.EndBand','tile',side,length/2,z+h,.26,length,.22,r=0)
            else:
                solid=length-gallery+.1
                b('Gable.End','tile',side,solid/2,z,.26,solid,top-z)
                b('Gable.Pier','tile',side,length-.13,z,.26,.26,top-z)
                span=length-solid-.26
                mid=solid+span/2
                b('Gable.Belt','brick',side,mid,z-.22,.24,span,1.1)
                b('Gable.Rail','steel',side,mid,z+1.08,.065,span,.055)
                if f==len(zs)-2:b('Gable.Cap','tile',side,mid,top-.44,.26,span,.44)
            if p['endWidths'][i]:
                end=p['endWidths'][i]
                b('Gable.Return','tile',end/2 if not i else W-end/2,length-.1,z,end,.2,top-z,r=0)
    deck(k,p,c,zs[-1],.22,True)
    parapet(k,W/2,.11,zs[-1],W,.22,p['parapet']-.07)
    for lo,hi in p['guardSpans']:
        parapet(k,(lo+hi)/2,D-.11,zs[-1],hi-lo,.22,p['parapet']-.07)
    for i,x in enumerate([0,W]):
        length=D-c['endCut'][i]
        parapet(k,x,length/2,zs[-1],.22,length,p['parapet']-.07)
        end=p['endWidths'][i]
        parapet(k,end/2 if not i else W-end/2,length-.11,zs[-1],end,.22,p['parapet']-.07)
        cut=c['endCut'][i]
        if cut:
            u=end if not i else W-end
            parapet(k,u,D-cut/2,zs[-1],.21,cut,p['parapet']-.07)
            for z,t in zip(zs,zs[1:]):
                b('Gable.Corner','tile',u,D-cut/2,z,.21,cut,t-z,r=0)
    for j in range(p['equipment']['drainEvery'],c['bays'],p['equipment']['drainEvery']):
        plumbing(k,j*w,-.12,zs[0],zs[-1]-zs[0])
    if not c['rotate']:
        for j in range(p['roof']['tankCount']):
            x=W*(j+1)/(p['roof']['tankCount']+1)
            b('Roof.Base','tile',x,4,zs[-1],2.18,2.18,.28)
            b('Roof.Tank','steel',x,4,zs[-1]+.28,1.88,1.88,1.31,sides=20)
            for dz in (.35,1.48):
                b('Roof.Ring','frame',x,4,zs[-1]+dz,1.94,1.94,.06,sides=20)
    if c['rotate']:k.turn(start,W,p['depth'])

def connector(k,p,idx,zs):
    b=k.box
    a,d=p['connections'][idx]
    n=p['bridgeBays']
    y=p['wingDepth']
    pitch=(p['depth']-2*y)/n
    length=n*pitch
    for f,z in enumerate(zs):
        b('Bridge.Deck','roof' if f==len(zs)-1 else 'floor',(a+d)/2,p['depth']/2,
          z-(.22 if f else z),d-a,length,.22 if f else z,r=0)
        if f==len(zs)-1:break
        h=zs[f+1]-z-.22
        for x in (a+.15,d-.15):
            for j in range(n+1):
                b('Bridge.Pier','tile',x,y+j*pitch,z,.3,.36,h)
            for j in range(n):
                v=y+(j+.5)*pitch
                if f:railing(k,x,v,z,pitch-.36,p,math.pi/2)
                b('Bridge.Header','tile',x,v,z+h-.4,.32,pitch,.62,r=0)
        for j in range(n):
            v=y+(j+.5)*pitch
            b('Bridge.Light','lamp',(a+d)/2,v,z+h-.08,.32,.32,.08,sides=12)
    for x in (a+.15,d-.15):
        parapet(k,x,p['depth']/2,zs[-1],.24,length,p['parapet']-.07)
    v=y+pitch*.6
    u=(a+d)/2
    height=p['roof']['housingHeight']
    b('Roof.Housing','tile',u,v,zs[-1],d-a-1.4,4,height)
    b('Roof.Cap','roof',u,v,zs[-1]+height,d-a-1.1,4.3,.16)
    if idx==p['entry']['connection']:
        e=p['entry']
        v=y+pitch*(e['bay']+.5)
        w=e['width']
        length=e['canopy']
        b('Entrance.Canopy','shade',d+length/2,v,3.36,length,w,.21)
        for s in [-1,1]:
            b('Entrance.Support','tile',d+length-.23,v+s*(w/2-.27),0,.27,.27,3.36)
            b('Entrance.Gate','frame',d-.16,v+s*1.95,zs[0],.19,.16,3.18)
        b('Entrance.Landing','stone',d+length/2,v,0,length,w,zs[0])
        b('Entrance.Step','stone',d+length+.18,v,0,.36,w,zs[0]/2)
        mark=len(k.made)
        k.sign(str(p['number'])+'号宿舍楼',0,0,3.2,2.62)
        o=k.made[mark]
        o.location.x=d+length+.025-k.offset.x
        o.location.y=v-k.offset.y
        o.rotation_euler.z=math.pi/2
