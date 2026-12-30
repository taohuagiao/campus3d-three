import math
from mathutils import Matrix,Vector
from parts import Kit

class Dorm(Kit):
    def __init__(self,*args):
        super().__init__(*args)
        self.made=[]

    def box(self,name,mat,x,y,z,w,d,h,angle=0,r=0,sides=0):
        if name in ('Frame.Post','Frame.Lintel','Balcony.Edge','Rooms.Jamb','Entrance.Canopy'):
            r=.014
        o=super().box(name,mat,x,y,z,w,d,h,angle,r,sides)
        self.made.append(o)
        return o

    def rotate(self,index,x,y,angle):
        rot=Matrix.Rotation(angle,3,'Z')
        for ob in self.made[index:]:
            ob.location=rot@(ob.location+self.offset)+Vector((x,y,0))-self.offset
            ob.rotation_euler=(rot@ob.rotation_euler.to_matrix()).to_euler()

    def turn(self,index,x,y):
        self.rotate(index,x,y,math.pi)
