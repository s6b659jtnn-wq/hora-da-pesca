// Dados inventados só para teste, no formato da Open-Meteo.
const C=require('../calc.js');
module.exports=function(now=Date.now()/1000,over={}){
 const d0=Date.parse(C.dia(now)+'T03:00:00Z')/1000-86400, n=216, time=[...Array(n)].map((_,i)=>d0+i*3600);
 const f=g=>time.map((t,i)=>g(i));
 const daily={time:[...Array(9)].map((_,i)=>d0+i*86400)};daily.sunrise=daily.time.map(t=>t+5.35*3600);daily.sunset=daily.time.map(t=>t+19.2*3600);
 const mar=C.PRAIAS.map((p,k)=>({hourly:{time,wave_height:f(i=>(over.onda||1)+.9*Math.sin(i/28+k/9)**2),wave_direction:f(()=>140),wave_period:f(i=>8+2*Math.sin(i/30)),sea_surface_temperature:f(()=>24.1),sea_level_height_msl:f(i=>.3*Math.cos(i*2*Math.PI/12.42)+.1*Math.cos(i*2*Math.PI/25.8))}}));
 const tempo=C.PRAIAS.map((p,k)=>({daily,hourly:{time,wind_speed_10m:f(i=>14+9*Math.sin(i/9+k/5)),wind_direction_10m:f(()=>45),wind_gusts_10m:f(i=>24+9*Math.sin(i/9)),precipitation:f(()=>0),precipitation_probability:f(()=>20),temperature_2m:f(i=>25+3*Math.sin((i-9)/24*6.283)),pressure_msl:f(i=>1013+3*Math.sin(i/14)),weather_code:f(i=>i==50?95:2),is_day:f(i=>+(i%24>=6&&i%24<19))}}));
 return {mar,tempo};
};
