'use strict';
// Sample the equirectangular NASA map using the same orthographic camera as the route.
window.earthLayer = (async function(){
 const image=new Image();
 image.src='./earth.jpg';
 await image.decode();
 const surface=document.createElement('canvas');
 const gl=surface.getContext('webgl2',{alpha:true,antialias:false});
 if(!gl)return null;
 const program=gl.createProgram();
 function shader(type,source){
  const sh=gl.createShader(type);
  gl.shaderSource(sh,'#version 300 es\n'+source);
  gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  gl.attachShader(program,sh);
 }
 shader(gl.VERTEX_SHADER,`
 void main(){
   vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
   gl_Position=vec4(p,0.,1.);
 }`);
 shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 uniform mat3 basis;
 uniform vec3 camera;
 uniform sampler2D earth;
 out vec4 color;
 void main(){
   vec2 xy=(gl_FragCoord.xy-camera.xy)/camera.z;
   float r=length(xy);
   if(r>1.0){color=vec4(0.);return;}
   vec3 n=vec3(xy,sqrt(max(0.,1.-r*r)));
   vec3 v=basis*n;
   vec2 uv=vec2(.5+atan(v.x,v.z)/6.2831853,.5-asin(clamp(v.y,-1.,1.))/3.14159265);
   vec3 c=texture(earth,uv).rgb;
   c=pow(c,vec3(.78)) * (0.66+0.49*max(0.,dot(n,normalize(vec3(-.35,.32,1.)))));
   c+=vec3(.12,.48,.95)*pow(1.-n.z,3.);
   color=vec4(c,1.);
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 let source=image;
 const width=Math.min(image.width,gl.getParameter(gl.MAX_TEXTURE_SIZE));
 if(width<image.width){
  source=document.createElement('canvas');source.width=width;source.height=width/2;
  source.getContext('2d').drawImage(image,0,0,width,width/2);
 }
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,source);
 if(gl.getError()!==gl.NO_ERROR)return null;
 const basis=gl.getUniformLocation(program,'basis'),cam=gl.getUniformLocation(program,'camera');
 return function(ctx,right,north,front,r,y){
  if(gl.isContextLost()||!gl.isProgram(program))return false;
  const scale=ctx.canvas.width/720;
  if(surface.width!==ctx.canvas.width){
   surface.width=ctx.canvas.width;surface.height=ctx.canvas.height;
   gl.viewport(0,0,surface.width,surface.height);
  }
  gl.uniformMatrix3fv(basis,false,[...right,...north,...front]);
  gl.uniform3f(cam,360*scale,(1280-y)*scale,r*scale);
  gl.drawArrays(gl.TRIANGLES,0,3);
  ctx.drawImage(surface,-360,-y,720,1280);
  return true;
 };
})().catch(()=>null);
