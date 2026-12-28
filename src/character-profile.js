// Cubic interpolation of measured horizontal sections. The first column
// is the row in the reference drawing, the others are landmark coordinates.
export function profile(rows){
  return y=>{
    let i=1;
    while(i<rows.length-1 && y>rows[i][0])i++;
    const a=rows[i-1],b=rows[i],before=rows[i-2]||a,after=rows[i+1]||b;
    const h=b[0]-a[0],t=Math.max(0,Math.min(1,(y-a[0])/h));
    const result=[];
    for(let k=1;k<a.length;k++){
      const m=h*(b[k]-before[k])/(b[0]-before[0]);
      const n=h*(after[k]-a[k])/(after[0]-a[0]);
      result.push(a[k]+t*(m+t*(3*(b[k]-a[k])-2*m-n+t*(m+n+2*(a[k]-b[k])))));
    }
    return result;
  };
}
