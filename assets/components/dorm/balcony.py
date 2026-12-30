"""Room facade in wing-local metres. +Y points from the balcony to the gallery."""
import math
from classroom import railing
from service import condenser

def grille(k,x,y,z,w,h):
    b=k.box
    b('Grille.Kerb','tile',x,y,z,w,.18,.29)
    for i in range(24):
        b('Grille.Upright','mesh',x+w*((i+.5)/24-.5),y,z+.29,.022,.032,h-.29)
    for i in range(14):
        b('Grille.Cross','mesh',x,y-.027,z+.33+i*(h-.4)/14,w,.025,.02)
    for i in (-1,0,1):
        b('Grille.Rail','mesh',x,y+.032,z+h*(.54+.32*i),w,.055,.06)

def rack(k,x,z,w,depth,rng,chance):
    b=k.box
    y=depth*.41
    for s in (-1,1):
        b('Drying.Bracket','steel',x+s*w*.39,y,z-.39,.032,.035,.39)
        b('Drying.Foot','steel',x+s*w*.39,y,z-.042,.14,.105,.042)
    b('Drying.Rod','steel',x,y,z-.4,w*.87,.035,.035)
    if rng.random()>chance:return
    for j in rng.sample(range(5),rng.randint(2,5)):
        a=x+(j-2)*w*.158
        tint='cloth'+str(rng.randrange(7))
        long=rng.random()<.34
        length=.94 if long else .68
        b('Drying.Hook','steel',a,y,z-.53,.019,.02,.14)
        b('Laundry.Towel' if long else 'Laundry.Shirt',tint,a,y,z-.53-length,.39,.045,length,r=0)
        if not long:
            for s in (-1,1):
                sleeve=b('Laundry.Sleeve',tint,a+s*.235,y,z-.79,.116,.049,.225,r=0)
                sleeve.rotation_euler.y=-s*.32

def balcony(k,x,z,w,h,p,rng,ac):
    b=k.box
    d=p['depth']
    b('Balcony.Edge','brick',x,.104,z,w,.21,.15)
    if p['railWall']:
        railing(k,x,.18,z+.15,w-.31,p)
    else:
        v=p['railHeight']
        for a in (.215,.87*v,v):
            b('Balcony.Handrail','steel',x,.19,z+a,w-.31,.06,.049)
        for j in range(p['bars']):
            u=x+(w-.31)*((j+.5)/p['bars']-.5)
            b('Balcony.Baluster','steel',u,.19,z+.24,.026,.029,v-.24)
    rack(k,x,z+h,w,d,rng,p['laundryChance'])
    # Wash basin on brackets, inset bowl and tap on the party wall.
    u=x-w/2+.48
    b('Drain.Bowl','frame',u,1.24,z+.786,.51,.58,.06)
    for s in (-1,1):
        b('Drain.Rim','wash',u+s*.276,1.24,z+.78,.045,.69,.125)
        b('Drain.Lip','wash',u,1.24+s*.317,z+.78,.51,.056,.125)
        b('Drain.Support','steel',u,1.24+s*.22,z+.71,.64,.045,.07)
    b('Drain.Trap','pipe',u,1.24,z,.08,.08,.79,sides=8)
    b('Drain.Tap','steel',u-.24,1.23,z+.89,.036,.04,.24)
    b('Drain.Spout','steel',u-.15,1.23,z+1.1,.2,.04,.037)
    b('Drain.Inlet','gasket',u,.51,z+.004,.125,.125,.012,sides=8)
    if ac:
        condenser(k,x+w/2-.74,.52,z+.16)
        b('HVAC.Line','pipe',x+w/2-.35,1.15,z+.36,.055,1.2,.05)

def unit(k,x,z,w,h,p,rng,label,ac=False):
    b=k.box
    d=p['balcony']['depth']
    hall=p['wingDepth']-p['corridor']
    start=x-w/2
    if not p.get('exteriorOnly'):b('Rooms.Party','tile',start,(hall+d)/2,z,.16,hall-d-.2,h,r=0)
    b('Balcony.Return','tile',start,(d+.23)/2,z,.15,d-.43,h,r=0)
    # Open balcony leaf, fixed glazing and a high transom.
    a=start+.47
    b('Rooms.Jamb','tile',start+.235,d,z,.47,.2,h,r=0)
    b('Rooms.Header','tile',x+.235,d,z+2.75,w-.47,.2,h-2.75,r=0)
    b('Rooms.Transom','glass',a+.55,d,z+2.23,1.1,.04,.52)
    for u in (a,a+1.1):
        b('Rooms.Frame','frame',u,d,z,.07,.18,2.75)
    b('Rooms.Lintel','frame',a+.55,d,z+2.19,1.1,.15,.07)
    b('Rooms.Leaf','door',a+.07,d+.54,z+.02,.052,1.02,2.16)
    b('Rooms.Lock','steel',a+.11,d+.95,z+.98,.075,.16,.037)
    span=w-1.61
    mid=a+1.14+span/2
    b('Rooms.Apron','tile',mid,d,z,span,.2,.87,r=0)
    b('Rooms.Sill','tile',mid,d,z+.87,span,.31,.06)
    b('Rooms.Pane','glass',mid,d,z+.93,span,.02,1.82)
    for j in range(1,4):
        b('Rooms.Mullion','frame',mid+span*(j/3-.5),d,z+.93,.047,.096,1.82)
    b('Rooms.Bar','frame',mid,d,z+2.19,span,.1,.055)
    if rng.random()<.71:
        b('Rooms.Curtain','curtain',mid+span*.15,d+.1,z+.95,span*.65,.028,1.73)
    if p.get('exteriorOnly'):
        return balcony(k,x,z,w,h,p['balcony'],rng,ac)
    # Corridor side, keep threshold and door swing clear of the common path.
    u=start+1.08
    for off,width in [(.25,.5),((w+1.66)/2,w-1.66)]:
        b('Gallery.Wall','tile',start+off,hall,z,width,.2,h,r=0)
    for s in (-1,1):
        b('Gallery.Jamb','frame',u+s*.55,hall,z,.06,.24,2.66)
    b('Gallery.Header','tile',u,hall,z+2.66,1.16,.2,h-2.66,r=0)
    b('Gallery.Door','door',u,hall,z+.01,1.04,.064,2.22)
    b('Gallery.Handle','steel',u+.36,hall+.085,z+1,.19,.11,.037)
    for j in range(5):
        b('Gallery.Vent','frame',u,hall,z+2.27+j*.085,1.04,.09,.035)
    k.plate(label,u,hall+.118,z+2.76)
    balcony(k,x,z,w,h,p['balcony'],rng,ac)
