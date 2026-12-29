// Small Canvas 2D primitives for the software-rendered scenes.
export function drawing(c) {
  function line(x,y,u,v,color,width=1) {
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function circle(x,y,r,color) {
    c.beginPath()
    c.arc(x,y,r,0,2*Math.PI)
    c.fillStyle = color
    c.fill()
  }
  function ellipse(x,y,a,b,color) {
    c.beginPath()
    c.ellipse(x,y,a,b,0,0,Math.PI*2)
    c.fillStyle = color
    c.fill()
  }
  function rect(x,y,w,h,color) {
    c.fillStyle = color
    c.fillRect(x,y,w,h)
  }
  function label(str,x,y,size,color='white',align='center',font='sans-serif',weight='bold') {
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.font = weight+' '+size+'px '+font
    c.fillText(str,x,y)
  }
  function fade(top,bottom,...colors) {
    const fill = c.createLinearGradient(0,top,0,bottom)
    colors.forEach((value,i)=>fill.addColorStop(i/(colors.length-1),value))
    return fill
  }
  return {label,line,ellipse,circle,fade,rect}
}
