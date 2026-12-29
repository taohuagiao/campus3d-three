def stairs(kit,x,y,z,rise,p):
    b=kit.box
    n,w,run=p['steps'],p['flightWidth'],p['run']
    b('Stairs.Landing','floor',x+w,y+run+p['landing']/2,z+rise/2-.19,w*2,p['landing'],.19)
    for j in range(2):
        start=y+run*j
        dy=(-1 if j else 1)*run
        bottom=z+rise*j/2
        # Sloped waist meets the underside of every riser.
        from math import atan2,hypot
        waist=b('Stairs.Waist','tile',x+(j+.5)*w,start+dy/2,bottom+rise/4-.345,
                w-.025,hypot(dy,rise/2),.21)
        waist.rotation_euler.x=atan2(rise/2,abs(dy))*(-1 if j else 1)
        for i in range(n):
            level=bottom+rise*(i+1)/(2*n)
            v=start+dy*(i+.5)/n
            b('Stairs.Tread','floor',x+(j+.5)*w,v,level-.25,w-.012,run/n,.25)
            if i%3==0:
                for s in (.08,w-.08):
                    b('Stairs.Post','steel',x+j*w+s,v,level,.04,.04,.96)
        for s in (.08,w-.08):
            u=x+j*w+s
            for a in (.52,1.02):
                kit.rod('Stairs.Rail','steel',(u,start,bottom+a),(u,start+dy,bottom+rise/2+a),.058)

def drain(kit,x,y,z,h):
    kit.rod('Equipment.Drain','tile',(x,y,z),(x,y,z+h),.12)
    for j in range(int(h/2)):
        kit.box('Equipment.Collar','frame',x,y,z+.5+2*j,.144,.144,.055,sides=12)

def condenser(kit,x,y,z,width=.93):
    b=kit.box
    b('HVAC.Unit','tile',x,y,z,width,.36,.65)
    for j in range(14):
        b('HVAC.Vent','frame',x,y+.187,z+.055+.04*j,width*.8,.018,.019)
    for s in (-1,1):
        b('HVAC.Bracket','steel',x+s*width*.32,y,z-.05,.05,.45,.05)

def parapet(kit,x,y,z,w,d,height):
    kit.box('Roof.Parapet','tile',x,y,z,w,d,height)
    kit.box('Roof.Coping','tile',x,y,z+height,w+.08,d+.08,.07)
