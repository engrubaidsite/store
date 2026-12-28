/* ================= Mechanical: engines (IC, jet, rocket) ================= */
var EI='Working cycles',EM='Size, power and fuel',EP='Parts and motion',JD='Jet engines',JP='Parts and basics',RD='Rocket engine',RF='Flight';
D3('ic','icreal','Real design','Engine from power and speed','Give the power you need. The app finds bore, stroke, valves, fuel and air.',
`P Power wanted|kW|60
N Speed at that power|rpm|5000
k Kind||2|2=4 stroke,1=2 stroke
n Cylinders||4
p_b Mean effective pressure (petrol 9, turbo petrol 16, diesel 7, turbo diesel 15)|bar|9.5
s Stroke ÷ bore||1
r Compression ratio||10
g Fuel use (petrol 270, diesel 215)|g/kWh|270
A_F Air for each kg of fuel (petrol 14.7, diesel 22)|kg|14.7
H_u Heat of the fuel (petrol 43, diesel 42.6)|MJ/kg|43
l Rod length ÷ crank radius||3.5
B_c Bore, if you want another size (0 = automatic)|mm|0`,
`# Size
V_d Engine size needed|cm³|600*k*P/(p_b*N)*1000|0
B_1 Bore, exact|mm|(4*V_d/n*1000/(PI*s))^(1/3)
B Bore chosen|mm|B_c>0 ? B_c : round(B_1)|0
S Stroke chosen|mm|round(s*B)|0
V_1 Size of one cylinder|cm³|PI/4*B^2*S/1000
V Real engine size|cm³|V_1*n|0
V_c Space above the piston|cm³|V_1/(r-1)
# Power
P_e Real power|kW|p_b*V/1000*N/(600*k)
P_h Real power|hp|P_e*1.341
T Torque|N·m|9550*P_e/N
c_m Mean piston speed|m/s|2*S*N/60000
# Fuel and air
m_f Fuel|kg/h|g*P_e/1000
eta Efficiency|%|360*P_e/(m_f*H_u)
m_a Air|kg/h|m_f*A_F
P_w Heat to the cooling water, about 30 %|kW|0.3*m_f*H_u/3.6
# First sizes of the parts
d_i Intake valve|mm|0.42*B
d_e Exhaust valve|mm|0.36*B
h_v Valve lift|mm|0.25*d_i
R Crank radius|mm|S/2
L Connecting rod length|mm|l*R
d_c Crank pin|mm|0.6*B
d_p Piston pin|mm|0.26*B`,
{fig:'piston',key:['V','B','S','P_e','T','c_m','m_f','eta'],chk:[['c_m>20','bad','Piston speed {c_m} m/s is too high. Use a shorter stroke, more cylinders or a lower speed.'],['c_m>15','warn','Piston speed {c_m} m/s is high for a long life. 8 to 15 m/s is normal.','Piston speed {c_m} m/s is normal.'],['r>12.5','info','Above about 12 : 1 petrol can knock. Diesel engines use 15 to 22.'],['1>0','info','Part sizes are first values from normal practice. Check the strength of piston, pin, rod and crank before making them.']]});
D3('ic','geom',EM,'Engine size and compression','','B Bore|mm|79.5\nS Stroke|mm|80.5\nn Cylinders||4\nr Compression ratio||10\nN Speed|rpm|6000','V_1 Size of one cylinder|cm³|PI/4*B^2*S/1000\nV Engine size|cm³|V_1*n|0\nV_c Space above the piston|cm³|V_1/(r-1)\ns Stroke ÷ bore||S/B\nc_m Mean piston speed|m/s|2*S*N/60000',{fig:'piston',key:['V','V_1','V_c','s','c_m']});
D3('ic','power',EM,'Power and torque from pressure','','p_b Mean effective pressure|bar|10\nV Engine size|cm³|1600\nN Speed|rpm|5500\nk Kind||2|2=4 stroke,1=2 stroke\neta_m Mechanical efficiency|%|85','P Power|kW|p_b*V/1000*N/(600*k)\nP_h Power|hp|P*1.341\nT Torque|N·m|9550*P/N\nP_i Power made on the piston|kW|P/(eta_m/100)\nP_f Lost to friction|kW|P_i-P',{fig:'piston',key:['P','P_h','T','P_f']});
D3('ic','test',EM,'Engine test: fuel use and efficiency','','T Measured torque|N·m|140\nN Speed|rpm|3000\nm_f Fuel used|kg/h|11\nH_u Heat of the fuel|MJ/kg|43\nV Engine size|cm³|1600\nk Kind||2|2=4 stroke,1=2 stroke\nm_a Air used|kg/h|160\nrho Air density|kg/m³|1.184','P Power|kW|T*N/9550\np_b Mean effective pressure|bar|600*k*P/(V/1000*N)\ng Fuel use|g/kWh|m_f*1000/P\neta_b Efficiency|%|360*P/(m_f*H_u)\nA_F Air ÷ fuel||m_a/m_f\nlambda Lambda (petrol)||A_F/14.7\neta_v Filling of the cylinders|%|100*m_a/(rho*V/1000000*N/k*60)',{key:['P','g','eta_b','lambda','eta_v'],chk:[['lambda<0.95','info','Rich mixture: more fuel than needed.'],['lambda>1.05','info','Lean mixture: more air than needed. Normal for diesel.']]});
var CY='r Compression ratio||10\ngamma Gas factor γ||1.4\nT_1 Air temperature at the start|°C|27\np_1 Pressure at the start|bar|1\n',CK=['eta','w','p_m','p_3','T_3'];
D3('ic','otto',EI,'Otto cycle (petrol)','Heat is added at constant volume.',CY+'q Heat added for each kg of air|kJ/kg|1800','c_v Heat capacity|kJ/kg·K|0.287/(gamma-1)\nT_a Start temperature|K|T_1+273.15\nT_2 After compression|K|T_a*r^(gamma-1)\np_2 After compression|bar|p_1*r^gamma\nT_3 Hottest point|K|T_2+q/c_v\np_3 Highest pressure|bar|p_2*T_3/T_2\nT_4 After expansion|K|T_3/r^(gamma-1)\np_4 After expansion|bar|p_3/r^gamma\neta Efficiency|%|100*(1-1/r^(gamma-1))\nw Work for each kg|kJ/kg|q*eta/100\nv_1 Volume of 1 kg at the start|m³/kg|0.287*T_a/(p_1*100)\np_m Mean effective pressure|bar|w/(v_1*(1-1/r))/100',{fig:'pv',key:CK});
D3('ic','diesel',EI,'Diesel cycle','Heat is added at constant pressure.',CY.replace('||10','||18')+'q Heat added for each kg of air|kJ/kg|1500','c_v Heat capacity at constant volume|kJ/kg·K|0.287/(gamma-1)\nc_p Heat capacity at constant pressure|kJ/kg·K|gamma*c_v\nT_a Start temperature|K|T_1+273.15\nT_2 After compression|K|T_a*r^(gamma-1)\np_2 After compression|bar|p_1*r^gamma\nT_3 Hottest point|K|T_2+q/c_p\np_3 Highest pressure|bar|p_2\nr_c Cut off ratio||T_3/T_2\nT_4 After expansion|K|T_a*r_c^gamma\np_4 After expansion|bar|p_1*T_4/T_a\neta Efficiency|%|100*(1-c_v*(T_4-T_a)/q)\nw Work for each kg|kJ/kg|q*eta/100\nv_1 Volume of 1 kg at the start|m³/kg|0.287*T_a/(p_1*100)\np_m Mean effective pressure|bar|w/(v_1*(1-1/r))/100',{fig:'pv',key:CK});
D3('ic','dual',EI,'Dual cycle (real diesel)','Part of the heat at constant volume, part at constant pressure.',CY.replace('||10','||18')+'q Heat added for each kg of air|kJ/kg|1500\nx Part added at constant volume|%|40','c_v Heat capacity at constant volume|kJ/kg·K|0.287/(gamma-1)\nc_p Heat capacity at constant pressure|kJ/kg·K|gamma*c_v\nT_a Start temperature|K|T_1+273.15\nT_2 After compression|K|T_a*r^(gamma-1)\np_2 After compression|bar|p_1*r^gamma\nT_x After the first heat|K|T_2+q*x/100/c_v\np_3 Highest pressure|bar|p_2*T_x/T_2\nT_3 Hottest point|K|T_x+q*(1-x/100)/c_p\nr_c Cut off ratio||T_3/T_x\nT_4 After expansion|K|T_3*(r_c/r)^(gamma-1)\np_4 After expansion|bar|p_1*T_4/T_a\neta Efficiency|%|100*(1-c_v*(T_4-T_a)/q)\nw Work for each kg|kJ/kg|q*eta/100\nv_1 Volume of 1 kg at the start|m³/kg|0.287*T_a/(p_1*100)\np_m Mean effective pressure|bar|w/(v_1*(1-1/r))/100',{fig:'pv',key:CK});
D3('ic','crank',EP,'Piston motion and forces','Piston, rod and crank at one angle.','S Stroke|mm|80\nl Rod length|mm|140\nB Bore|mm|80\nN Speed|rpm|3000\ntheta Crank angle after top|°|30\np Gas pressure on the piston|bar|40\nm Mass of piston, pin and rod top|kg|0.6','R Crank radius|mm|S/2\nomega Turning speed|rad/s|2*PI*N/60\nphi Rod angle|°|asin(R/l*sin(theta*DEG))/DEG\nx Piston below the top|mm|R*(1-cos(theta*DEG))+l*(1-cos(phi*DEG))\nv Piston speed|m/s|R/1000*omega*(sin(theta*DEG)+R/l*sin(theta*DEG)*cos(theta*DEG)/cos(phi*DEG))\na Piston acceleration|m/s²|R/1000*omega^2*(cos(theta*DEG)+R/l*cos(2*theta*DEG))\nF_g Gas force|N|p/10*PI/4*B^2|0\nF_i Inertia force|N|-m*a|0\nF_p Force on the pin|N|F_g+F_i|0\nF_s Side push on the cylinder wall|N|F_p*tan(phi*DEG)|0\nF_l Force along the rod|N|F_p/cos(phi*DEG)|0\nT Torque on the crank|N·m|F_l*sin((theta+phi)*DEG)*R/1000',{fig:'piston',key:['x','v','a','F_p','F_l','T'],chk:[['l<=S/2','bad','The rod must be longer than the crank radius.']]});
D3('ic','valve',EP,'Valve size and gas speed','','B Bore|mm|80\nS Stroke|mm|80\nN Speed|rpm|6000\nd_v Valve diameter|mm|32\nn_v Intake valves in each cylinder||2\nh Valve lift|mm|9','c_m Mean piston speed|m/s|2*S*N/60000\nA_v Smallest opening of the valves|mm²|n_v*min(PI*d_v*h*0.866,PI/4*(0.85*d_v)^2)\nv Gas speed through the valves|m/s|c_m*PI/4*B^2/A_v\nZ Mach index||PI/4*B^2/(n_v*PI/4*d_v^2)*c_m/(0.35*343)',{key:['v','Z','A_v'],chk:[['Z>0.6','warn','Mach index {Z} is above 0.6, the engine cannot fill well at this speed. Use bigger or more valves.','Mach index {Z} is below 0.6: good filling.']]});
D3('ic','turbo',EP,'Turbocharger and intercooler','','T_1 Air temperature|°C|25\np_1 Air pressure|bar|1\nPR Pressure ratio||2\neta_c Compressor efficiency|%|72\neta_i Intercooler efficiency|%|70\nm Air flow|kg/s|0.12','T_2 After the compressor|°C|(T_1+273.15)*(1+(PR^0.2857-1)/(eta_c/100))-273.15\nT_3 After the intercooler|°C|T_2-eta_i/100*(T_2-T_1)\nk Air density gain||PR*(T_1+273.15)/(T_3+273.15)\nP Compressor power|kW|m*1.005*(T_2-T_1)',{key:['T_2','T_3','k','P']});
D3('ic','flyw',EP,'Flywheel size','Keeps the speed steady between power strokes.','P Power|kW|30\nN Speed|rpm|1500\nk_e Energy change ÷ work of one turn||0.5|2.4=1 cylinder 4 stroke,1.2=2 cylinders 4 stroke,0.5=4 cylinders 4 stroke,0.15=6 cylinders 4 stroke\nC_s Allowed speed change||0.02\nD Mean rim diameter|mm|350\nb Rim width|mm|50\nrho Density|kg/m³|7850','omega Turning speed|rad/s|2*PI*N/60\nW Work of one turn|J|P*60000/N\ndE Energy change|J|k_e*W\nI Inertia needed|kg·m²|dE/(C_s*omega^2)\nm Rim mass|kg|I/(D/2000)^2\nh Rim thickness|mm|m/(rho*PI*D/1000*b/1000)*1000\nv Rim speed|m/s|PI*D*N/60000',{key:['I','m','h','v'],chk:[['v>30','warn','Rim speed {v} m/s is too high for cast iron. Use steel, or a smaller diameter.']]});
D3('ic','car',EP,'Vehicle speed and pull','From engine through gears to the wheel.','N Engine speed|rpm|3000\nT Engine torque|N·m|140\ni_g Gearbox ratio||1.4\ni_f Final drive ratio||4.1\nD Wheel diameter|mm|630\neta Efficiency|%|90','N_w Wheel speed|rpm|N/(i_g*i_f)\nv Vehicle speed|km/h|PI*D/1000*N_w*0.06\nT_w Wheel torque|N·m|T*i_g*i_f*eta/100\nF Pull at the road|N|T_w/(D/2000)|0',{key:['v','T_w','F']});
/* ---------- jet ---------- */
var JH=`h Height|km|10
M_0 Flight Mach number||0.8
`,JO=`T_0 Outside temperature|K|isaT(h)
p_0 Outside pressure|kPa|isaP(h)
V_0 Flight speed|m/s|M_0*sqrt(1.4*287*T_0)
T_t2 Air at the intake|K|T_0*(1+0.2*M_0^2)
p_t2 Pressure after the intake|kPa|p_0*(1+0.2*M_0^2)^3.5*pi_d/100`;
D3('jet','tjet',JD,'Turbojet','Full cycle with real component efficiencies.',JH+`m Air flow|kg/s|50
PR Compressor pressure ratio||12
T_t4 Gas before the turbine|K|1500
eta_c Compressor efficiency|%|86
eta_t Turbine efficiency|%|90
eta_b Burner efficiency|%|99
pi_b Pressure kept in the burner|%|95
pi_d Pressure kept in the intake|%|97
eta_n Nozzle efficiency|%|97
H_u Heat of the fuel|MJ/kg|43`,
'# Intake\n'+JO+`
# Compressor and burner
T_t3 After the compressor|K|T_t2*(1+(PR^0.2857-1)/(eta_c/100))
p_t3 After the compressor|kPa|p_t2*PR
f Fuel for each kg of air||(1.148*T_t4-1.005*T_t3)/(eta_b/100*H_u*1000-1.148*T_t4)
# Turbine
T_t5 After the turbine|K|T_t4-1.005*(T_t3-T_t2)/(0.99*1.148*(1+f))
p_t5 After the turbine|kPa|p_t3*pi_b/100*(1-(1-T_t5/T_t4)/(eta_t/100))^4
# Nozzle and thrust
V_9 Jet speed|m/s|sqrt(2*1148*T_t5*eta_n/100*(1-(p_0/p_t5)^0.25))
F_s Thrust for each kg of air|N·s/kg|(1+f)*V_9-V_0
F Thrust|kN|m*F_s/1000
m_f Fuel|kg/s|f*m
S Fuel use for thrust|g/kN·s|f/F_s*1000000
eta_T Thermal efficiency|%|100*((1+f)*V_9^2-V_0^2)/2/(f*H_u*1000000)
eta_p Propulsive efficiency|%|100*F_s*V_0/(((1+f)*V_9^2-V_0^2)/2)
eta_o Overall efficiency|%|eta_T*eta_p/100`,{fig:'jet',key:['F','F_s','S','V_9','m_f','eta_o'],chk:[['p_t5<p_0','bad','No pressure is left for the jet. Lower the pressure ratio or raise the turbine temperature.'],['T_t4>1900','warn','More than 1900 K needs cooled blades of the newest alloys.'],['T_t4<=T_t3','bad','The gas before the turbine must be hotter than the air after the compressor.']]});
D3('jet','tfan',JD,'Turbofan (airliner engine)','A big fan moves cold air around the core.',JH+`m Total air flow|kg/s|400
B Bypass ratio||8
PR_f Fan pressure ratio||1.6
PR Total pressure ratio||35
T_t4 Gas before the turbine|K|1600
eta_c Compressor efficiency|%|88
eta_f Fan efficiency|%|90
eta_t Turbine efficiency|%|91
eta_b Burner efficiency|%|99.5
pi_b Pressure kept in the burner|%|96
pi_d Pressure kept in the intake|%|98
eta_n Nozzle efficiency|%|98
H_u Heat of the fuel|MJ/kg|43`,
'# Intake\n'+JO+`
# Fan, compressor and burner
T_t13 After the fan|K|T_t2*(1+(PR_f^0.2857-1)/(eta_f/100))
p_t13 After the fan|kPa|p_t2*PR_f
T_t3 After the compressor|K|T_t2*(1+(PR^0.2857-1)/(eta_c/100))
p_t3 After the compressor|kPa|p_t2*PR
f Fuel for each kg of core air||(1.148*T_t4-1.005*T_t3)/(eta_b/100*H_u*1000-1.148*T_t4)
# Turbine drives compressor and fan
T_t5 After the turbine|K|T_t4-1.005*(T_t3-T_t2+B*(T_t13-T_t2))/(0.99*1.148*(1+f))
p_t5 After the turbine|kPa|p_t3*pi_b/100*(1-(1-T_t5/T_t4)/(eta_t/100))^4
# Two jets and thrust
V_19 Cold jet speed|m/s|sqrt(2*1005*T_t13*eta_n/100*(1-(p_0/p_t13)^0.2857))
V_9 Hot jet speed|m/s|sqrt(2*1148*T_t5*eta_n/100*(1-(p_0/p_t5)^0.25))
F_c Thrust of the cold air|kN|m*B/(1+B)*(V_19-V_0)/1000
F_h Thrust of the hot gas|kN|m/(1+B)*((1+f)*V_9-V_0)/1000
F Total thrust|kN|F_c+F_h
m_f Fuel|kg/s|f*m/(1+B)
S Fuel use for thrust|g/kN·s|m_f*1000/F
eta_o Overall efficiency|%|100*F*1000*V_0/(m_f*H_u*1000000)`,{fig:'fan',key:['F','F_c','F_h','S','m_f','eta_o'],chk:[['p_t5<p_0','bad','The turbine cannot drive this fan. Use a smaller bypass ratio or a hotter turbine.'],['T_t5<500','warn','The turbine has very little energy left after it.']]});
D3('jet','ram',JD,'Ramjet','No compressor. The speed of flight presses the air.','h Height|km|15\nM_0 Flight Mach number||3\nm Air flow|kg/s|20\nT_t4 Gas after the burner|K|2200\npi_d Pressure kept in the intake|%|75\npi_b Pressure kept in the burner|%|92\neta_b Burner efficiency|%|97\neta_n Nozzle efficiency|%|97\nH_u Heat of the fuel|MJ/kg|43','# Intake\n'+JO+`
# Burner
f Fuel for each kg of air||(1.148*T_t4-1.005*T_t2)/(eta_b/100*H_u*1000-1.148*T_t4)
p_t4 After the burner|kPa|p_t2*pi_b/100
# Nozzle and thrust
V_9 Jet speed|m/s|sqrt(2*1148*T_t4*eta_n/100*(1-(p_0/p_t4)^0.25))
F_s Thrust for each kg of air|N·s/kg|(1+f)*V_9-V_0
F Thrust|kN|m*F_s/1000
S Fuel use for thrust|g/kN·s|f/F_s*1000000
eta_o Overall efficiency|%|100*F_s*V_0/(f*H_u*1000000)`,{fig:'ramjet',key:['F','F_s','S','V_9','eta_o'],chk:[['M_0<1.5','warn','A ramjet needs a high speed. Below about Mach 1.5 the pressure is too low.']]});
D3('jet','gt',JD,'Gas turbine for shaft power','Power plant, helicopter or turboprop core.','T_1 Air temperature|°C|15\nm Air flow|kg/s|20\nPR Pressure ratio||14\nT_3 Turbine inlet temperature|K|1450\neta_c Compressor efficiency|%|86\neta_t Turbine efficiency|%|89\npi_b Pressure kept in the burner|%|95\nH_u Heat of the fuel|MJ/kg|48','T_a Air temperature|K|T_1+273.15\nT_2 After the compressor|K|T_a*(1+(PR^0.2857-1)/(eta_c/100))\nT_4 After the turbine|K|T_3*(1-eta_t/100*(1-1/(PR*pi_b/100)^0.25))\nw_c Work for the compressor|kJ/kg|1.005*(T_2-T_a)\nw_t Work of the turbine|kJ/kg|1.148*(T_3-T_4)\nw Work left for the shaft|kJ/kg|w_t-w_c\nP Shaft power|kW|m*w|0\nq Heat added|kJ/kg|1.148*T_3-1.005*T_2\neta Efficiency|%|100*w/q\nm_f Fuel|kg/s|m*q/(H_u*1000)',{fig:'gt',key:['P','eta','T_2','T_4','m_f']});
D3('jet','thrust',JP,'Thrust of any jet','','m Air flow|kg/s|50\nm_f Fuel|kg/s|1\nV_0 Flight speed|m/s|240\nV_9 Jet speed|m/s|900\np_9 Pressure at the nozzle exit|kPa|26.5\np_0 Outside pressure|kPa|26.5\nA_9 Nozzle exit area|m²|0.3','F_m Thrust from speed|kN|((m+m_f)*V_9-m*V_0)/1000\nF_p Thrust from pressure|kN|(p_9-p_0)*A_9\nF Thrust|kN|F_m+F_p\nP Useful power|MW|F*V_0/1000\neta_p Propulsive efficiency|%|200/(1+V_9/V_0)',{fig:'jet',key:['F','F_m','F_p','P','eta_p']});
D3('jet','isa',JP,'Air at height (standard atmosphere)','','h Height, up to 30 km|km|11\nV Speed|km/h|900','T Temperature|K|isaT(h)\nT_c Temperature|°C|T-273.15\np Pressure|kPa|isaP(h)\nrho Density|kg/m³|p*1000/(287.05*T)\na Speed of sound|m/s|sqrt(1.4*287.05*T)\nM Mach number||V/3.6/a\nT_t Temperature felt by the nose|°C|T*(1+0.2*M^2)-273.15',{key:['T_c','p','rho','a','M']});
D3('jet','comp',JP,'Compressor','','m Air flow|kg/s|50\nT_1 Inlet temperature|K|288\nPR Pressure ratio||12\neta_c Efficiency|%|86\nPR_s Pressure ratio of one stage||1.3','T_2 Outlet temperature|K|T_1*(1+(PR^0.2857-1)/(eta_c/100))\nP Power|MW|m*1.005*(T_2-T_1)/1000\nn Stages||ceil(ln(PR)/ln(PR_s))|0',{key:['T_2','P','n']});
D3('jet','noz',JP,'Nozzle: is the flow choked?','','p_t Pressure before the nozzle|kPa|200\np_0 Outside pressure|kPa|101.3\nT_t Gas temperature|K|900\ngamma Gas factor γ||1.333\nA Throat area|m²|0.1','r_c Critical pressure ratio||((gamma+1)/2)^(gamma/(gamma-1))\nr Real pressure ratio||p_t/p_0\nT_e Temperature at the exit|K|r>r_c ? T_t*2/(gamma+1) : T_t/r^((gamma-1)/gamma)\nV Exit speed|m/s|sqrt(2*gamma*287/(gamma-1)*(T_t-T_e))\np_e Pressure at the exit|kPa|r>r_c ? p_t/r_c : p_0\nm Gas flow|kg/s|p_e*1000/(287*T_e)*A*V',{key:['r_c','r','V','m'],chk:[['r>r_c','info','The nozzle is choked: the gas leaves at the speed of sound. A longer opening nozzle gives more thrust.','The nozzle is not choked.']]});
/* ---------- rocket ---------- */
var PROP={lh2:['Liquid oxygen + liquid hydrogen',3400,13,1.2,5.5,1141,71],rp1:['Liquid oxygen + kerosene',3600,22.5,1.22,2.5,1141,810],ch4:['Liquid oxygen + methane',3550,21,1.2,3.4,1141,423],eth:['Liquid oxygen + ethanol',3300,23.5,1.21,1.6,1141,789],h2o2:['Hydrogen peroxide + kerosene',2900,22,1.2,7,1390,810],cold:['Cold nitrogen gas',290,28,1.4,1,0,0]};
D3('rocket','rnoz',RD,'Rocket engine and nozzle','Throat, exit, flow and specific impulse from thrust and chamber pressure.',
`F Thrust|kN|100
p_c Chamber pressure|bar|70
p_e Pressure at the nozzle exit|bar|0.7
p_a Outside pressure (sea level 1.013, space 0)|bar|1.013
T_c Chamber temperature|K|3600
M_w Molar mass of the gas|g/mol|22.5
gamma Gas factor γ||1.22
eta Real engine compared with ideal|%|94
O_F Oxidiser ÷ fuel, by mass||2.5
t Burn time|s|150`,
`# Gas and nozzle
R_g Gas constant|J/kg·K|8314.46/M_w
M_e Mach number at the exit||sqrt(2/(gamma-1)*((p_c/p_e)^((gamma-1)/gamma)-1))
eps Exit area ÷ throat area||1/M_e*(2/(gamma+1)*(1+(gamma-1)/2*M_e^2))^((gamma+1)/(2*(gamma-1)))
c_s Characteristic speed c*|m/s|sqrt(R_g*T_c/gamma)*((gamma+1)/2)^((gamma+1)/(2*(gamma-1)))
C_F Thrust factor||sqrt(2*gamma^2/(gamma-1)*(2/(gamma+1))^((gamma+1)/(gamma-1))*(1-(p_e/p_c)^((gamma-1)/gamma)))+(p_e-p_a)/p_c*eps
V_e Gas speed at the exit|m/s|M_e*sqrt(gamma*R_g*T_c/(1+(gamma-1)/2*M_e^2))
# Performance
I_s Specific impulse|s|c_s*C_F*eta/100/G
m_p Propellant flow|kg/s|F*1000/(I_s*G)
A_t Throat area|cm²|m_p*c_s/(p_c*100000)*10000
D_t Throat diameter|mm|sqrt(4*A_t/PI)*10
D_e Exit diameter|mm|D_t*sqrt(eps)
L_n Nozzle length, 80 % bell|mm|0.8*(D_e-D_t)/2/tan(15*DEG)
# Propellant
m_f Fuel flow|kg/s|m_p/(1+O_F)
m_o Oxidiser flow|kg/s|m_p-m_f
M_p Propellant for the whole burn|kg|m_p*t|0`,
{fig:'rocket',preset:1,key:['I_s','D_t','D_e','eps','m_p','C_F','V_e','M_p'],chk:[['p_e<0.35*p_a','warn','The exit pressure is much lower than the outside pressure. The flow can break away from the nozzle wall. Use a shorter nozzle at low height.','The exit pressure suits the outside pressure.'],['p_e>=p_c','bad','The exit pressure must be lower than the chamber pressure.'],['1>0','info','This is the ideal nozzle theory taught in books. Rocket engines can explode. Only trained teams with the right permits may build and test them.']]});
D3('rocket','rsimple',RD,'Thrust and specific impulse','','m_p Propellant flow|kg/s|30\nV_e Gas speed at the exit|m/s|2800\np_e Pressure at the exit|bar|0.7\np_a Outside pressure|bar|1.013\nD_e Exit diameter|mm|600','A_e Exit area|m²|PI/4*(D_e/1000)^2\nF_1 Thrust from speed|kN|m_p*V_e/1000\nF_2 Thrust from pressure|kN|(p_e-p_a)*100*A_e\nF Thrust|kN|F_1+F_2\nI_s Specific impulse|s|F*1000/(m_p*G)',{fig:'rocket',key:['F','I_s','F_1','F_2']});
D3('rocket','tanks',RD,'Tank sizes','','M_p Propellant|kg|5000\nO_F Oxidiser ÷ fuel, by mass||2.5\nrho_o Oxidiser density (liquid oxygen 1141)|kg/m³|1141\nrho_f Fuel density (kerosene 810)|kg/m³|810\nu Empty space in the tank|%|5\nD Tank diameter|m|1.2','m_f Fuel|kg|M_p/(1+O_F)\nm_o Oxidiser|kg|M_p-m_f\nV_f Fuel tank|m³|m_f/rho_f*(1+u/100)\nV_o Oxidiser tank|m³|m_o/rho_o*(1+u/100)\nL_f Fuel tank length|m|V_f/(PI/4*D^2)\nL_o Oxidiser tank length|m|V_o/(PI/4*D^2)',{key:['m_f','m_o','V_f','V_o']});
D3('rocket','dv',RF,'Rocket equation (delta v)','How much speed a rocket can gain.','I_s Specific impulse|s|300\nm_0 Mass at the start|kg|10000\nm_1 Mass when the propellant is used|kg|2500','V_e Exhaust speed|m/s|I_s*G|0\nR Mass ratio||m_0/m_1\ndv Speed gain|m/s|V_e*ln(R)|0\nm_p Propellant|kg|m_0-m_1\nz Propellant part|%|100*m_p/m_0',{fig:'stage',key:['dv','R','m_p','z']});
D3('rocket','stages',RF,'Rocket with up to three stages','Type 0 for the stages you do not use.','m_L Payload|kg|1000\nI_1 Stage 1: specific impulse|s|290\np_1 Stage 1: propellant|kg|100000\ns_1 Stage 1: empty mass|kg|7000\nI_2 Stage 2: specific impulse|s|340\np_2 Stage 2: propellant|kg|20000\ns_2 Stage 2: empty mass|kg|1800\nI_3 Stage 3: specific impulse|s|0\np_3 Stage 3: propellant|kg|0\ns_3 Stage 3: empty mass|kg|0','M_3 Mass at stage 3 start|kg|m_L+p_3+s_3|0\nM_2 Mass at stage 2 start|kg|M_3+p_2+s_2|0\nM_1 Mass at lift off|kg|M_2+p_1+s_1|0\ndv_1 Speed gain, stage 1|m/s|I_1*G*ln(M_1/(M_1-p_1))|0\ndv_2 Speed gain, stage 2|m/s|I_2*G*ln(M_2/(M_2-p_2))|0\ndv_3 Speed gain, stage 3|m/s|I_3*G*ln(M_3/(M_3-p_3))|0\ndv Total speed gain|m/s|dv_1+dv_2+dv_3|0\nz Payload part|%|100*m_L/M_1',{fig:'stage',key:['dv','dv_1','dv_2','dv_3','M_1','z'],chk:[['dv<9300','info','Low orbit around Earth needs about 9300 to 9500 m/s including losses. This rocket gives {dv} m/s.','Enough for a low orbit around Earth (about 9300 to 9500 m/s with losses).']]});
D3('rocket','tw',RF,'Lift off: thrust and weight','','F Thrust|kN|1600\nm_0 Mass at lift off|kg|130000\nm_p Propellant flow|kg/s|560\nM_p Propellant|kg|100000','r Thrust ÷ weight||F*1000/(m_0*G)\na Acceleration at lift off|m/s²|F*1000/m_0-G\nt Burn time|s|M_p/m_p\na_e Acceleration at the end|m/s²|F*1000/(m_0-M_p)-G\ndv_g Speed lost to gravity, straight up|m/s|G*t|0',{fig:'stage',key:['r','a','t','a_e'],chk:[['r<=1','bad','The rocket does not lift off. Thrust must be larger than the weight.'],['r<1.2','warn','Thrust ÷ weight {r} is low. 1.2 to 1.6 is normal.','Thrust ÷ weight {r} is good.']]});
D3('rocket','orbit',RF,'Orbit speed and time','Round orbit around a planet.','h Height of the orbit|km|400\nR_p Planet radius (Earth 6371, Moon 1737, Mars 3390)|km|6371\nmu Gravity number (Earth 398600, Moon 4905, Mars 42828)|km³/s²|398600','r Distance from the centre|km|R_p+h\nv Orbit speed|km/s|sqrt(mu/r)\nv_e Speed to escape|km/s|sqrt(2*mu/r)\nt Time for one orbit|min|2*PI*sqrt(r^3/mu)/60\ng Gravity there|m/s²|mu/r^2*1000',{fig:'orbit',key:['v','v_e','t','g']});
D3('rocket','hoh',RF,'Move to a higher orbit (Hohmann)','Two short burns.','h_1 First orbit|km|300\nh_2 Second orbit|km|35786\nR_p Planet radius|km|6371\nmu Gravity number|km³/s²|398600','r_1 Inner radius|km|R_p+h_1\nr_2 Outer radius|km|R_p+h_2\ndv_1 First burn|km/s|sqrt(mu/r_1)*(sqrt(2*r_2/(r_1+r_2))-1)\ndv_2 Second burn|km/s|sqrt(mu/r_2)*(1-sqrt(2*r_1/(r_1+r_2)))\ndv Both burns|km/s|abs(dv_1)+abs(dv_2)\nt Travel time|hours|PI*sqrt((r_1+r_2)^3/(8*mu))/3600',{fig:'orbit',key:['dv_1','dv_2','dv','t']});
