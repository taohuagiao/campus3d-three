from math import pi

def window(kit,x,y,z,w,h,n=4,side=1):
    b=kit.box
    b('Windows.Sill','tile',x,y,z-.078,w+.12,.42,.078)
    b('Windows.Glass','glass',x,y,z+.04,w-.08,.018,h-.08)
    for u in range(n+1):
        b('Windows.Mullion','frame',x+(w-.05)*(u/n-.5),y,z,.05,.096,h)
    for t in (.03,h*.71,h-.03):
        b('Windows.Rail','frame',x,y,z+t-.028,w,.105,.056)
    for i in range(12):
        b('Windows.Curtain','curtain',x+w*((i+.5)/12-.5),y+side*(.09+.068*(i%2)),z+.09,w/12,.027,h-.13)

def door(kit,x,y,z,w,label):
    b=kit.box
    for s in (-1,1):
        b('Doors.Jamb','frame',x+s*(w/2-.04),y,z,.08,.26,2.58)
    b('Doors.Head','frame',x,y,z+2.58,w,.26,.09)
    b('Doors.Transom','glass',x,y,z+2.19,w-.16,.032,.39)
    b('Doors.Bar','frame',x,y,z+2.13,w-.16,.15,.06)
    # Both leaves open inward, clear of the passage.
    for s in (-1,1):
        u=x+s*(w/2-.115)
        b('Doors.Leaf','door',u,y+(w-.16)/4,z+.012,.063,(w-.16)/2,2.11)
        b('Doors.Handle','steel',u-s*.055,y+w/2-.21,z+.93,.05,.18,.035)
    kit.sign(label,x,y-.139,z+2.72,1.04)

def classroom(kit,a,z,h,p,f,index):
    b=kit.box
    w,y=p['width'],p['gallery']
    openings=[(x,p['doorWidth'],True) for x in p['doors']]+[(x,p['windowWidth'],False) for x in p['windows']]
    cursor=0
    for u,width,isdoor in sorted(openings):
        left=u-width/2
        b('Walls.Pier','tile',a+(cursor+left)/2,y,z,left-cursor,.24,h)
        cursor=u+width/2
        if isdoor:
            top=2.67
            door(kit,a+u,y,z,width,f'{p.get("number",1)}-{f+1}{index+1:02d}')
        else:
            top=p['sill']+p['windowHeight']
            b('Walls.Apron','tile',a+u,y,z,width,.24,p['sill']-.078)
            window(kit,a+u,y,z+p['sill'],width,p['windowHeight'],p['lights'])
        b('Walls.Lintel','tile',a+u,y,z+top,width,.24,h-top)
    b('Walls.Return','tile',a+(cursor+w)/2,y,z,w-cursor,.24,h)
    kit.rod('Equipment.Conduit','frame',(a,y-.16,z+h-.44),(a+w,y-.16,z+h-.44),.065)

def rear(kit,a,y,z,h,w,n,finish='brick'):
    b=kit.box
    span=w/n
    for i in range(n):
        x=a+span*(i+.5)
        b('Rear.Apron',finish,x,y,z,span,.27,.802)
        b('Rear.Head',finish,x,y,z+3.2,span,.27,h-3.2)
        for s in (-1,1):
            b('Rear.Jamb',finish,x+s*(span/2-.18),y,z+.802,.36,.27,2.398)
        window(kit,x,y,z+.88,span-.72,2.32,4,-1)
        b('Rear.Shade','tile',x,y+.35,z+3.25,span,.43,.11)

def railing(kit,x,y,z,length,p,angle=0):
    from math import cos,sin
    b=kit.box
    low,high=p['railWall'],p['railHeight']
    if low:b('Rail.Parapet','tile',x,y,z,length,.18,low,angle)
    b('Rail.Cap','steel',x,y,z+high,length,.057,.052,angle)
    n=max(2,round(length/(1.2 if low else .14)))
    for j in range(n):
        t=length*((j+.5)/n-.5)
        b('Rail.Post','steel',x+t*cos(angle),y+t*sin(angle),z+low,.033,.033,high-low)

def gallery(kit,x,y,z,w,depth,h,p,f,gate=False):
    b=kit.box
    b('Frame.Spandrel','tile',x,y,z+h-.42,w,.26,.42)
    b('Frame.Crossbeam','tile',x-w/2,y+depth/2,z+h-.29,.28,depth-.26,.29)
    b('Equipment.Light','lamp',x,y+depth/2,z+h-.082,.37,.37,.082,sides=20)
    if f:railing(kit,x,y,z,w-.38,p)
    elif not gate:
        for j in range(1,32):
            b('Grille.Vertical','steel',x+(w-.36)*(j/32-.5),y,z,.019,.019,h-.42)
        for j in range(10):
            b('Grille.Tie','steel',x,y-.015,z+.11+j*(h-.55)/10,w-.36,.017,.019)
