export type BlueprintPixel={x:number;y:number;color:string};
export type Blueprint={id:string;name:string;description:string;width:number;height:number;pixels:BlueprintPixel[]};
const line=(x1:number,y1:number,x2:number,y2:number,n:number,color:string)=>Array.from({length:n+1},(_,i)=>{const t=i/n;return{x:Math.round(x1+(x2-x1)*t),y:Math.round(y1+(y2-y1)*t),color};});
const circle=(cx:number,cy:number,r:number,color:string)=>Array.from({length:Math.round(2*Math.PI*r*2)},(_,i)=>{const t=i/(Math.round(2*Math.PI*r*2))*Math.PI*2;return{x:Math.round(cx+Math.cos(t)*r),y:Math.round(cy+Math.sin(t)*r),color};});
export const BLUEPRINTS:Blueprint[]=[
{id:"heart",name:"Pixel Heart",description:"A little symbol of the internet.",width:17,height:15,pixels:[...line(-5,-4,-2,-7,4,"#f04474"),...line(-2,-7,0,-4,4,"#f04474"),...line(0,-4,2,-7,4,"#f04474"),...line(2,-7,5,-4,4,"#f04474"),...line(-5,-4,0,7,12,"#f04474"),...line(5,-4,0,7,12,"#f04474")]},
{id:"smiley",name:"Happy Face",description:"The first thing every artist learns.",width:25,height:25,pixels:[...circle(0,0,11,"#ffd43b"),{x:-4,y:-3,color:"#17191f"},{x:4,y:-3,color:"#17191f"},...line(-4,4,0,6,3,"#17191f"),...line(0,6,4,4,3,"#17191f")]},
{id:"rocket",name:"Little Rocket",description:"A tiny launch into the unknown.",width:17,height:25,pixels:[...line(0,-11,0,8,19,"#e7e8ef"),...circle(0,-4,3,"#3985f6"),...line(-4,5,-8,10,5,"#ff8b3d"),...line(4,5,8,10,5,"#ff8b3d"),...line(-2,9,0,13,5,"#ffd43b"),...line(0,13,2,9,5,"#ffd43b")]}
];
