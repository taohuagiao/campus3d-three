"""Dining shells. Survey X/Z in metres, axes converted at each elevation."""
import sys,json,math
from pathlib import Path
import bpy,bmesh,subprocess
from collections import defaultdict

def delivery():
    # Triangulate n-gons for consistent glTF tangents. Keep linked runs,
    # batch uncommon sizes by finish only after saving the editable file.
    batches=defaultdict(list)
    for mesh in bpy.data.meshes:
        if any(len(f.vertices)>4 for f in mesh.polygons):
            bm=bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.triangulate(bm,faces=list(bm.faces))
            bm.to_mesh(mesh)
            bm.free()
    for ob in k.made:
        if ob.data.users<9:
            batches[ob.active_material.name].append(ob)
    for name,objects in batches.items():
        if len(objects)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects:ob.select_set(True)
        active=objects[0]
        active.data=active.data.copy()
        bpy.context.view_layer.objects.active=active
        bpy.ops.object.join()
        active.name='Finish.'+name

def letters(text,x,y,z,w,color):
    name='Sign'+text
    path=out/'textures'/(name+'.png')
    font=next(Path('/usr/share/fonts').rglob('NotoSansMonoCJK*.ttc'))
    subprocess.run(['magick','-background','none','-fill','#'+color,'-font',str(font),
                    '-gravity','center','-size','600x150','label:'+text,str(path)],check=True)
    k.sign(text,x,y,z,w)
    nt=k.mat[name].node_tree
    img=next(n for n in nt.nodes if n.type=='TEX_IMAGE')
    nt.links.new(img.outputs['Alpha'],nt.nodes.get('Principled BSDF').inputs['Alpha'])
    k.mat[name].surface_render_method='BLENDED'

components=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(components/p) for p in ('teaching','dorm')]
from kit import Dorm
from instances import pack
from service import parapet
pi=math.pi

# Draw a wall in a local frame facing -Y. Openings use absolute survey chainage.
def wall(x,z,angle,lo,hi,windows,h,finish='tile',door=None):
    m=len(k.made)
    cursor=lo
    def span(a,b,y,t,mat,depth=.26):
        if b-a>.001:B('Shell.Wall',mat,(a+b)/2,0,h+y,b-a,depth,t,r=.009)
    for u,w in sorted(windows+([door] if door else [])):
        a,b=u-w/2,u+w/2
        assert a>=cursor-.001 and b<=hi+.001,(lo,hi,a,b,cursor)
        span(cursor,a,0,H,finish,.38)
        gate=door and u==door[0]
        sill=0 if gate else (.23 if h<1 and finish=='brick' else .87)
        head=3.1 if gate else H-.61
        if sill:span(a,b,0,sill,'sand' if finish=='brick' else finish)
        span(a,b,head,H-head,finish,.36)
        if gate:
            for s in (-1,1):
                for mat,d,off in [('glass',.92,.46),('frame',.054,.92),('steel',.035,.81)]:
                    B('Door.Leaf',mat,u+s*(w/2-.08),-off,h+(.95 if mat=='steel' else 0),.047,d,.68 if mat=='steel' else 2.6)
                B('Door.Jamb','frame',u+s*w/2,0,h,.11,.25,head)
            sill=2.6
        else:B('Window.Sill','stone',u,0,h+sill-.04,w,.42,.055)
        B('Window.Pane','glass',u,.035,h+sill,w,.027,head-sill)
        n=math.ceil(w/1.04)
        for j in range(n+1):
            B('Window.Frame','frame',a+w*j/n,-.025,h+sill,.058,.115,head-sill)
        for y in ([head,sill] if gate else [head,sill,head-.76]):
            B('Window.Transom','frame',u,-.03,h+y-.032,w,.13,.064)
        cursor=b
    span(cursor,hi,0,H,finish,.38)
    k.rotate(m,x,-z,angle)

def rooftop():
    for z in [N,S]:parapet(k,c,-z,T,R-L,.22,.91)
    for x in [L,R]:parapet(k,x,-mid,T,.22,S-N-.22,.91)
    B('Roof.Deck','roof',c,-mid,T-.094,R-L,S-N,.096)

def ac(x,y,h):
    B('Plant.Case','tile',x,y,h,1.08,.44,.75)
    B('Plant.Fan','dark',x-.13,y-.23,h+.098,.56,.055,.56)
    for i in range(10):B('Plant.Fin','steel',x-.13,y-.27,h+.12+i*.054,.57,.036,.019)
    for s in [-1,1]:B('Plant.Support','steel',x+s*.37,y,h-.05,.051,.68,.05)

def plaza_stair():
    # The outer flight starts at the plaza, returns against the dining wall.
    x,z=-358,45.45
    run,width,depth=3.3,1.65,4.95
    B('Shell.Partition','tile',-363,-z,0,.18,4.28,T)
    B('Shell.Partition','tile',-359.5,-47.6,0,7,.18,F+H)
    B('Plaza.SharedWall','tile',-359.5,-S,0,7,.21,H)
    B('Plaza.Entry','floor',-355.5,-z,F-.14,1,4.28,.14)
    for f in range(3):
        h=F+f*H
        B('Plaza.Landing','floor',-357,-z,h-.18,2,4.28,.18)
        if f:
            B('Plaza.SharedWall','tile',-360.5,-S,h,5,.21,H)
            B('Plaza.Header','tile',-357,-S,h+3,2,.21,H-3)
            # The landing belongs to the continuous west wing slab.
            if f==2:B('Shell.Slab','floor',-369,-z,h-.18,12,47.6-S,.18)
        # Low strings leave the stair visible through the south windows.
        if f<2:
            for side in (-1,1):
                y=-z-side*width
                k.rod('Plaza.WallRail','steel',(x,y,h+.99+(0 if side>0 else H)),
                      (x-run,y,h+.99+H/2),.07)
        if f!=1:B('Plaza.EndGuard','steel',x,-z+(-1 if f else 1)*width/2,h,.12,width,1.1)
        if f==2:continue
        B('Plaza.Turn','floor',x-(depth+run)/2,-z,h+H/2-.22,depth-run,2*width,.22)
        for side in (-1,1):
            for j in range(12):
                u=x-(j+.5)*run/12
                top=h+(j+1 if side>0 else 23-j)*H/24
                B('Plaza.Step','stone',u,-z-side*width/2,top-.32,run/12,width,.32)
                B('Plaza.Post','steel',u,-z-side*.08,top,.045,.045,.95)
            y=-z-side*.08
            k.rod('Plaza.Handrail','steel',(x,y,h+.99+(0 if side>0 else H)),
                  (x-run,y,h+.99+H/2),.085)

def first_roof():
    # One stepped roof, with no parapet crossing the stair or the west wing.
    south,corner=47.6,-356
    ring=[(L,N),(R,N),(R,S),(corner,S),(corner,south),(L,south)]
    for (x,z),(u,v) in zip(ring,ring[1:]+ring[:1]):
        parapet(k,(x+u)/2,-(z+v)/2,T,abs(u-x) or .22,abs(v-z) or .22,.91)
    deck=B('Roof.Deck','roof',(L+corner)/2,-(N+south)/2,T-.094,corner-L,south-N,.096)
    right=B('Roof.Deck','roof',(corner+R)/2,-mid,T-.094,R-corner,S-N,.096)
    # Weld the two roof regions as one editable solid in the source blend.
    mod=deck.modifiers.new('Continuous roof','BOOLEAN')
    mod.operation='UNION'
    mod.object=right
    bpy.context.view_layer.objects.active=deck
    deck.data=deck.data.copy()
    bpy.ops.object.modifier_apply(modifier=mod.name)
    k.made.remove(right)
    bpy.data.objects.remove(right,do_unlink=True)

def north_stair():
    # Front elevation faces +X. Both doors meet the same east landing.
    x,z=-328.55,22.46
    width,run,depth=1.65,3.3,4.95
    for f in range(3):
        h=F+f*H
        B('North.Landing','floor',(R+x)/2,-(N+24.11)/2,h-.18,R-x,24.11-N,.18)
        B('North.Reveal','tile',x-depth/2,-(N+z-width)/2,h,depth,z-width-N,.18)
        B('North.West','tile',x-depth,-z,h,.16,3.48,H)
        B('North.Partition','tile',x-depth/2,-z-width,h,depth,.16,H)
        B('North.Header','tile',(R+x)/2,-z-width,h+3.15,R-x,.16,H-3.15)
        if f!=1:B('North.Guard','steel',x,-z+(-1 if f else 1)*width/2,h,.12,width,1.1)
        if f==2:continue
        B('North.Turn','floor',x-(depth+run)/2,-z,h+H/2-.22,depth-run,2*width,.22)
        for side in (-1,1):
            for j in range(12):
                u=x-(j+.5)*run/12
                top=h+(j+1 if side>0 else 23-j)*H/24
                B('North.Step','stone',u,-z-side*width/2,top-.32,run/12,width,.32)
                B('North.Post','steel',u,-z-side*.08,top,.045,.045,.95)
            y=-z-side*.08
            k.rod('North.Rail','steel',(x,y,h+.99+(0 if side>0 else H)),(x-run,y,h+.99+H/2),.085)
    # One raised end bay with a continuous recessed slit beside the entrance.
    B('Roof.Stair','tile',(R-.2-334)/2,-(N+24.5)/2,T,334+R-.2,24.5-N,1.85)
    B('Roof.Front','tile',R,-23.025,T,.4,2.95,1.85)
    # Full-height glazing between tiled jambs, with transoms at the landings.
    for a,b in [(N,20.74),(21.55,21.8)]:
        B('Shell.Pier','tile',R,-(a+b)/2,F,.38,b-a,T+1.85-F)
    for u in [20.74,21.55]:
        B('North.Mullion','frame',R,-u,F,.15,.065,T+1.85-F)
    pitch=(T+1.85-F)/10
    for j in range(10):
        B('North.Glass','glass',R,-21.145,F+j*pitch,.04,.81,pitch)
        B('North.Transom','frame',R,-21.145,F+j*pitch,.14,.81,.08)
    B('Entry.Sales','fire',R+.13,-24.91,F,.38,1.3,.93)
    B('Entry.Counter','stone',R+.23,-24.91,F+.93,.56,1.38,.08)
    B('Entry.Fascia','fire',R+.14,-24.91,F+2.36,.32,1.36,.63)

def first():
    for f in range(3):
        h=F+f*H
        panes=[(-40.3,4.8),(-34.6,5),(-30.1,1.15),(-28,1.15),(-25.9,1.15)] if f else [(-40,5),(-34,5),(-24.91,1.28)]
        wall(R,0,pi/2,-S,-24.15,panes,h,door=None if f else (-p['entrance'],3.8))
        if f:
            wall(R,0,pi/2,-24.15,-21.8,[(-23,1.05)],h)
        else:
            # Open portal without a door leaf across the first flight.
            B('Shell.Header','tile',R,-22.975,F+3.16,.38,2.35,H-3.16)
        wall(L,0,-pi/2,N,S,[(24,3),(36,3.5),(41,3)],h,door=None if f else (27.65,3.2))
        wall(0,N,pi,-R,375,[(339+8*i,6.15) for i in range(5)],h)
        # Keep the original 12 m escalator landing open on level two.
        if f:
            wall(0,47.6,0,L,-356,[(-371.7,5.6),(-365.5,5.6),(-359.3,5.4)],h,'brick')
            wall(L,0,-pi/2,S,47.6,[(45.46,3.1)],h)
            wall(-356,0,pi/2,-47.6,-S,[(-45.46,3.1)],h,'brick')
        else:
            wall(0,S,0,L,-363,[(-369,8)],h)
        if f==1:
            wall(0,S,0,-356,-345.5,[(-350.75,9.6)],h,'brick')
            wall(0,S,0,-333.5,R,[(-330,6)],h,'brick')
        else:
            windows=[(-354.18,2.75),(-343.75,6.25),(-336.78,6.54),(-330,6.05)]
            if f:windows.append((-349.75,5))
            wall(0,S,0,-356,R,windows,h,'brick',None if f else (-349.75,5.1))
        if f:
            for j in range(11):
                B('Window.Curtain','taupe',R-.23,-42.55+j*.96,h+.87,.048,.65,2.85)
    plaza_stair()
    north_stair()
    for i in range(14):
        for j in range(5):
            x,y=-372+i*3.03,-26.4-j*2.93
            B('Roof.Collector','panel',x,y,T+.004,2.92,2.82,.16)
            for dy in [-.7,0,.7]:B('Roof.Strip','steel',x,y+dy,T+.164,2.91,.028,.02)
    first_roof()
    m=len(k.made)
    for u in [-34.7,-29.2]:ac(u,-.42,8.27)
    B('Entry.Canopy','tile',-29.66,-1.55,3.94,16.6,3.14,.35,r=.025)
    for j in range(91):B('Entry.Soffit','brick',-37.73+j*.18,-1.6,3.81,.076,3,.13)
    for u in [-36.96,-21.48]:B('Entry.Pillar','tile',u,-2.41,0,.54,.54,3.84,sides=24)
    for u in [-35,-32,-29,-26]:B('Entry.Post','frame',u,-2.85,4.28,.048,.05,.64)
    letters('小食代',-34,-2.91,4.37,4.2,'a2182a')
    letters('校园美食广场',-28.6,-2.91,4.29,5.6,'a2182a')
    k.sign('第一食堂',-30.39,-.23,1.42,1.6)
    k.rotate(m,R,0,pi/2)

def portal(x,z,angle,main):
    m=len(k.made)
    w=10 if main else 5
    paint='orange' if main else 'gold'
    for s in [-1,1]:
        B('Entry.Panel',paint,s*(w/4+.85),-.245,F,w/2-1.7,.2,3)
        B('Entry.Trim','steel',s*1.76,-.37,F,.15,.14,3)
    B('Entry.Header',paint,0,-.25,F+3,w,.23,.62)
    k.sign('乐味餐饮' if main else '乐味餐厅',0,-.39,F+2.96,2.5)
    for j in range(2):B('Entry.Step','stone',0,-1+j*.1,F*j/2,w+.6,2-j*.2,F/2)
    if main:
        letters('第二食堂',0,-.21,8.61,3.78,'842f29')
        B('Entry.Awning','glass',0,-1.29,4.14,11,2.48,.052)
        for j in range(-5,6):
            B('Entry.Rib','frame',j,-1.29,4,.1,2.45,.14)
            if j%4==0:k.rod('Entry.Stay','steel',(j,-2.4,4.15),(j,-.15,6.38),.066)
        for y in [-2.42,-1.28]:B('Entry.Girder','frame',0,y,4,11,.09,.14)
        for s in [-1,1]:
            k.rod('Entry.Trim','lamp',(s*4.98,-.38,3.72),(s*2.5,-.38,3.05),.064)
            k.rod('Entry.Trim','lamp',(s*2.5,-.38,3.05),(s*4,-.38,.16),.064)
        letters('Hello! 茂职',3.65,-.41,2.19,2,'ffde78')
        B('Entry.Bin','green',4.5,-.74,F,.52,.52,1,r=.04)
        B('Entry.Lid','dark',4.5,-.74,F+1,.57,.57,.07)
    k.rotate(m,x,-z,angle)

def outside_stair():
    z=p['westDeck']
    y=-z
    B('Stair.Landing','tile',L-1.25,y,F+H-.24,2.5,3.6,.24)
    B('Stair.Base','tile',L-6,y,-.72,12,3.6,.87)
    B('Stair.Mid','tile',L-6.25,y,F,1.5,3.6,H/2)
    B('Stair.Cover','tile',L-6,y,8.55,12.4,4.3,.32)
    for a in [1.8,6.25,11.48]:
        B('Stair.Column','tile',L-a,y+1.86,-.72,.36,.36,9.27,sides=20)
    for i in range(6):
        x=L-1.25-i*1.82
        B('Stair.Jamb','tile',x,y-1.9,F,1.22,.2,8.4)
        B('Stair.Slit','glass',x-.91,y-1.9,F,.6,.06,7.2)
        B('Stair.Head','tile',x-.91,y-1.9,F+7.2,.6,.2,1.2)
    for a,h in [(2.5,H),(7,H/2)]:
        for i in range(12):
            t=h-i*H/24
            B('Stair.Tread','stone',L-a-(i+.5)*.25,y,F+t-.22,.25,3.6,.22)
            if a==7:B('Stair.Store','tile',L-a-(i+.5)*.25,y,F,.25,3.35,max(.01,t-.22))
        for s in [-1,1]:
            v=y+s*1.59
            for j in range(5):B('Stair.Post','steel',L-a-j*.75,v,F+h-j*H/8-.15,.055,.055,1.16)
            for d in [.35,.62,1]:
                k.rod('Stair.Handrail','steel',(L-a,v,F+h+d),(L-a-3,v,F+h-H/2+d))
                k.rod('Stair.Rail','steel',(L-a,v,F+h+d),(L-(0 if a<3 else 5.5),v,F+h+d))
    B('Stair.End','tile',L-11.61,y-1.9,F,.98,.2,8.4)
    B('Stair.String','tile',L-4,y,F+H*.75-.32,3.68,3.56,.22).rotation_euler.y=-math.atan2(H/2,3)
    # The west forecourt serves both entrances. Keep a clear route at the toe.
    for j in range(6):
        for t in range(3):
            B('Entry.Paving','floor',L-2.5-t*5,-N-2.3-j*4.6,-.16,4.994,4.594,.212)
    for j in range(9):
        B('Entry.Grate','frame',L-3.2,-N-11-j*.051,.053,1.17,.025,.01)
    y=-N-15.8
    B('Stair.Ramp','stone',L-1,y-1.2,(F+.052)/2-.2,1.92,2.4,.2).rotation_euler.x=.0408
    for x in [L-.18,L-1.9]:
        k.rod('Stair.Guard','steel',(x,y,1.08),(x,y-2.4,.93))
        for v in [0,2.4]:B('Stair.Post','steel',x,y-v,0,.05,.05,1.08 if not v else .93)

def second():
    a=p['entrance']
    for f in range(3):
        h=F+f*H
        windows=[(-a+i*10.3,9.58) for i in [-3,-2,-1,1,2]+([0] if f else [])]
        wall(0,N,pi,-R,-L,windows,h,'brick',None if f else (-a,3.36))
        wall(R,0,pi/2,-S,-N,[(-N-5,8),(-N-24.7,3.8)]+([] if not f else [(-N-14,6)]),h,'brick',
             (-N-14,3.36) if not f else None)
        wall(L,0,-pi/2,N,S-3.68,[(N+5,8),(N+19.7,6)]+([(N+13,5)] if f else []),h,'brick',door=(N+13,3.36) if not f else (p['westDeck'],3.36) if f==1 else None)
        if f:B('Shell.West','tile',L,-S+1.84,h,.38,3.68,H)
        wall(0,S,0,L,R,[(L+4+6*i,3) for i in range(10)],h)
    portal(a,N,pi,True)
    portal(L,N+13,-pi/2,False)
    outside_stair()
    # Stainless wash trough outside the yellow side door.
    B('Entry.Basin','steel',L-.5,-N-20.41,.82,.67,2.03,.21)
    for j in range(4):
        v=-N-19.61-j*.53
        B('Entry.Drain','dark',L-.5,v,1.03,.45,.43,.01)
        B('Entry.Tap','steel',L-.26,v,1.04,.045,.05,.27)
        B('Entry.Spout','steel',L-.36,v,1.31,.25,.05,.05)
    for v in [-N-19.6,-N-21.2]:
        B('Entry.Leg','steel',L-.56,v,-.18,.065,.065,1)
    B('Entry.Hydrant','fire',L-.36,-N-7,0,.18,.18,1.08,sides=10)
    B('Entry.Valve','fire',L-.36,-N-7,.84,.38,.14,.14)
    k.sign('第二食堂'+' 2F',0,-.22,7.5,2.1)
    k.rotate(len(k.made)-1,L,-p['westDeck'],-pi/2)
    rooftop()
    for x,y,w,d in [(L+4,-S+4,8,8),(R-3,-N-3,6,6),(R-4,-S+2,8,4)]:
        B('Roof.House','tile',x,y,T,w,d,2.27)
        B('Roof.Cap','roof',x,y,T+2.27,w+.22,d+.22,.13)
    for x in [L+2,R-2]:
        for j in range(8):
            y=-mid-7+j*2
            B('Plant.Unit','steel',x,y,T,1.36,1.4,.92)
            B('Plant.Intake','dark',x,y,T+.92,1,1,.04,sides=16)
            for i in range(-4,5):B('Plant.Grille','steel',x+i*.1,y,T+.97,.023,1,.023)
    for j in range(4):
        x=L+17+j*10
        B('Service.Duct','steel',x,-S-.86,3,.86,.86,11.45)
        B('Service.Elbow','steel',x,-S+1.25,13.63,.85,3.4,.81)
        B('Service.Inlet','steel',x,-S-.21,3,.85,.56,.86)
        for i in range(9):B('Service.Band','frame',x,-S-.86,3.26+i*1.23,.91,.91,.045)
        ac(x+2,-S-.41,7.93)
        B('Service.Pipe','tile',x-1,-S-.25,0,.14,.14,T+.9,sides=10)
    for j in range(4):
        for t in range(12):B('Service.Grille','frame',L+2.65+j*6+t*.245,-S-.22,F+.87,.024,.034,2.77)
    B('Service.Shutter','gold',L-10.13,-S+1,0,.12,4.64,3.6)
    for j in range(30):B('Service.Louvre','sand',L-10.2,-S+1,j*.12,.026,4.6,.028)
    for t in [F+H,F+2*H]:B('Service.Balcony','tile',L+6,-S-.84,t-.2,12,1.7,.2)
    for j in range(81):B('Service.Bar','steel',L+j*.15,-S-1.58,F+H,.035,.04,1)
    B('Service.Rail','steel',L+6,-S-1.58,F+H+1,12,.07,.07)

for i in (map(int,sys.argv[sys.argv.index('--')+1:]) if '--' in sys.argv else [1,2]):
    out=components.parent/'buildings'/f'dining-0{i}'
    p=json.loads((out/'config.json').read_text())
    x,_,z=p['origin']
    L,N,R,S=p['bounds']
    H,F=p['rise'],p['floor']
    c,mid,T=(L+R)/2,(N+S)/2,F+3*H
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root=bpy.context.scene.collection
    bpy.context.scene.unit_settings.system='METRIC'
    k=Dorm(root,out,(x,-z,0),dict(frame='66564c',sand='e5c998',orange='da672b',gold='dbad36',green='187255',taupe='97867b',panel='3c4c61'))
    B=k.box
    (first if i==1 else second)()
    bpy.context.view_layer.update()
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(out.name+'.blend')),compress=True)
    delivery()
    file=components.parents[1]/'public/models/buildings'/(out.name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',export_tangents=True)
    pack(file)
