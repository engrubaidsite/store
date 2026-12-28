/* ================= Mechanical: hydraulics ================= */
var GC='Cylinders and press',GP='Pumps and motors',GL='Pipes and valves',GS='System parts',GW='Water and flow';
D3('hyd','hreal','Real design','Hydraulic system from your load','Give the load, stroke and time. The app chooses cylinder, pump, motor, pipes and tank.',
`m Load on the cylinder|kg|5000
L Stroke|mm|600
t Time to move out|s|8
p_w Working pressure|bar|150
r Rod size ÷ bore||0.56
eta_c Cylinder efficiency|%|92
dp Pressure lost in pipes and valves|bar|12
N Electric motor speed|rpm|1450
eta_v Pump volumetric efficiency|%|93
eta_t Pump total efficiency|%|85
K Rod end condition||2|2=Free end (jack),1=Both ends on pins,0.7=One end guided,0.5=Both ends guided
n_b Safety against bending||3.5
D_c Bore, if you want another size (0 = automatic)|mm|0
d_c Rod, if you want another size (0 = automatic)|mm|0`,
`# Force and cylinder
F Force needed|kN|m*G/1000
D_1 Smallest bore|mm|sqrt(4*F*1000/(PI*p_w/10*eta_c/100))
D Bore chosen|mm|D_c>0 ? D_c : stdcyl(D_1)|0
d_1 Smallest rod against bending|mm|(64*n_b*F*1000*(K*L)^2/(PI^3*206000))^0.25
d Rod chosen|mm|d_c>0 ? d_c : stdrod(max(d_1,r*D))|0
A_1 Piston area|cm²|PI/4*D^2/100
A_2 Area on the rod side|cm²|PI/4*(D^2-d^2)/100
p_c Pressure in the cylinder|bar|F*100/(A_1*eta_c/100)
F_b Load that would bend the rod|kN|PI^2*206000*PI*d^4/64/(K*L)^2/1000
n_r Safety of the rod||F_b/F
# Speed and flow
v_1 Speed out|m/s|L/1000/t
Q Oil flow needed|L/min|A_1*v_1*6
V_g Pump size needed|cm³/rev|Q*1000/(N*eta_v/100)
V_p Pump size chosen|cm³/rev|stdpump(V_g)
Q_p Real pump flow|L/min|V_p*N/1000*eta_v/100
t_1 Real time out|s|A_1*L/10/1000/Q_p*60
t_2 Real time back|s|A_2*L/10/1000/Q_p*60
# Power
p_p Pressure at the pump|bar|p_c+dp
p_r Relief valve setting|bar|1.1*p_p|0
P_i Power at the pump shaft|kW|p_p*Q_p/(600*eta_t/100)
P_m Electric motor|kW|stdmotor(P_i)
# Pipes, tank and heat
d_p Pressure pipe inside (4.5 m/s)|mm|stdtube(sqrt(4*Q_p/60000/(PI*4.5))*1000)|0
d_r Return pipe inside (2 m/s)|mm|stdtube(sqrt(4*Q_p/60000/(PI*2))*1000)|0
d_s Suction pipe inside (0.8 m/s)|mm|stdtube(sqrt(4*Q_p/60000/(PI*0.8))*1000)|0
V_t Tank|L|ceil((4*Q_p+1.2*A_1*L/10000)/10)*10|0
P_h Heat while working|kW|P_i-F*L/1000/t_1`,
{fig:'circuit',key:['D','d','Q_p','V_p','P_m','p_r','V_t','n_r'],chk:[['p_c>p_w','bad','The bore is too small: it needs {p_c} bar, more than your {p_w} bar.','The cylinder needs {p_c} bar, within your {p_w} bar.'],['n_r<n_b','bad','The rod can bend. Safety {n_r}, wanted {n_b}. Use a thicker rod or a guide.','Rod safety against bending is {n_r}.'],['p_p>250','warn','More than 250 bar needs piston pumps and high pressure hoses.'],['1>0','info','Lifting a load? Add a pilot check valve or counterbalance valve on the cylinder, so the load stays up if a hose breaks.']]});
D3('hyd','cyl',GC,'Cylinder force and speed','','D Bore|mm|100\nd Rod|mm|56\np Pressure|bar|160\nQ Oil flow|L/min|40\nL Stroke|mm|500\neta Efficiency|%|92','A_1 Piston area|cm²|PI/4*D^2/100\nA_2 Area on the rod side|cm²|PI/4*(D^2-d^2)/100\nF_1 Push force|kN|p*A_1/100*eta/100\nF_2 Pull force|kN|p*A_2/100*eta/100\nv_1 Speed out|m/s|Q/(6*A_1)\nv_2 Speed back|m/s|Q/(6*A_2)\nt_1 Time out|s|L/1000/v_1\nt_2 Time back|s|L/1000/v_2\nV Oil for one stroke out|L|A_1*L/10000\nQ_r Flow out of the rod side|L/min|Q*A_2/A_1',{fig:'cyl',key:['F_1','F_2','v_1','v_2','t_1','t_2'],chk:[['d>=D','bad','The rod must be thinner than the bore.']]});
D3('hyd','press',GC,'Hydraulic press or jack (Pascal)','A small force on a small piston lifts a big load.','F_1 Force on the small piston|N|300\nd_1 Small piston|mm|20\nd_2 Big piston|mm|120\ns_1 One stroke of the small piston|mm|50\nH Lift height wanted|mm|100','A_1 Small area|mm²|PI/4*d_1^2\nA_2 Big area|mm²|PI/4*d_2^2\np Oil pressure|bar|10*F_1/A_1\nF_2 Force on the big piston|kN|F_1*A_2/A_1/1000\ni Force gain||A_2/A_1\ns_2 Lift for one stroke|mm|s_1*A_1/A_2\nn Strokes needed||ceil(H/s_2)|0',{fig:'press',key:['p','F_2','i','s_2','n']});
D3('hyd','rod',GC,'Rod bending (Euler)','','d Rod diameter|mm|56\nL Stroke or free length|mm|1200\nK End condition||2|2=Free end,1=Both ends on pins,0.7=One end guided,0.5=Both ends guided\nF Load|kN|40','I Second moment of area|mm⁴|PI*d^4/64\nL_k Bending length|mm|K*L\nF_b Load that bends the rod|kN|PI^2*206000*I/L_k^2/1000\nn_s Safety||F_b/F',{fig:'column',key:['F_b','n_s','L_k'],chk:[['n_s<3.5','bad','Safety {n_s} is below 3.5.','Safety {n_s}.']]});
D3('hyd','pump',GP,'Pump flow and power','','V_g Pump size|cm³/rev|28\nN Speed|rpm|1450\np Pressure|bar|180\neta_v Volumetric efficiency|%|93\neta_m Mechanical efficiency|%|92','Q Flow|L/min|V_g*N/1000*eta_v/100\nP_o Oil power|kW|p*Q/600\nP_i Shaft power|kW|P_o/(eta_v/100*eta_m/100)\nT Shaft torque|N·m|9550*P_i/N\nP_m Next standard motor|kW|stdmotor(P_i)',{fig:'gpump',key:['Q','P_i','T','P_m']});
D3('hyd','gpump',GP,'Gear pump size from its gears','Two equal gears in a housing.','m Module|mm|3\nz Teeth||12\nb Width|mm|25\nN Speed|rpm|1450\neta_v Volumetric efficiency|%|90','V_g Oil for each turn|cm³/rev|2*PI*z*m^2*b/1000\nQ Flow|L/min|V_g*N/1000*eta_v/100\nd_a Gear outside diameter|mm|m*(z+2)\na Centre distance|mm|m*z\nv Tip speed|m/s|PI*d_a*N/60000',{fig:'gpump',key:['V_g','Q','d_a','a'],chk:[['v>8','warn','Tip speed {v} m/s is high. The suction side can lose oil contact (cavitation).']]});
D3('hyd','hmot',GP,'Hydraulic motor','','V_g Motor size|cm³/rev|100\nQ Oil flow|L/min|60\ndp Pressure drop|bar|150\neta_v Volumetric efficiency|%|94\neta_m Mechanical efficiency|%|92','N Speed|rpm|Q*1000/V_g*eta_v/100\nT Torque|N·m|V_g*dp/(20*PI)*eta_m/100\nP Shaft power|kW|2*PI*N*T/60000',{fig:'gpump',key:['N','T','P']});
D3('hyd','pipe',GL,'Pressure lost in a pipe','Darcy formula. The friction factor is found with the Colebrook equation.','Q Flow|L/min|60\nd Inside diameter|mm|20\nL Pipe length|m|12\nnu Oil viscosity|cSt|46\nrho Density|kg/m³|870\neps Roughness|mm|0.03\nK Sum of bend and valve factors||4','v Flow speed|m/s|Q/60000/(PI/4*(d/1000)^2)\nRe Reynolds number||v*d/nu*1000|0\nf Friction factor||darcy(Re,eps/d)\ndp_1 Lost in the straight pipe|bar|f*L/(d/1000)*rho*v^2/2/100000\ndp_2 Lost in bends and valves|bar|K*rho*v^2/2/100000\ndp Total loss|bar|dp_1+dp_2\nP Power lost|kW|dp*Q/600',{fig:'pipe',key:['v','Re','f','dp','P'],chk:[['Re<2300','info','Smooth (laminar) flow.','Turbulent flow.'],['v>6','warn','Flow speed {v} m/s is high for a pressure pipe. Use a larger pipe.']]});
D3('hyd','psize',GL,'Pipe size from the flow','','Q Flow|L/min|60\nv_p Speed in the pressure pipe|m/s|4.5\nv_r Speed in the return pipe|m/s|2\nv_s Speed in the suction pipe|m/s|0.8','d_p Pressure pipe, inside|mm|sqrt(4*Q/60000/(PI*v_p))*1000\nd_r Return pipe, inside|mm|sqrt(4*Q/60000/(PI*v_r))*1000\nd_s Suction pipe, inside|mm|sqrt(4*Q/60000/(PI*v_s))*1000\nD_p Next standard, pressure|mm|stdtube(d_p)|0\nD_r Next standard, return|mm|stdtube(d_r)|0\nD_s Next standard, suction|mm|stdtube(d_s)|0',{fig:'pipe',key:['D_p','D_r','D_s']});
D3('hyd','wall',GL,'Pipe wall thickness','','p Highest pressure|bar|250\nD Outside diameter|mm|30\nS_u Tensile strength of the pipe|MPa|360\nn_s Safety||4','sigma Allowed stress|MPa|S_u/n_s\nt Smallest wall|mm|p/10*D/(2*sigma)\nd Largest inside diameter|mm|D-2*t',{fig:'pipe',key:['t','d','sigma']});
D3('hyd','orif',GL,'Orifice and throttle valve','','d Hole diameter|mm|3\ndp Pressure drop|bar|50\nrho Density|kg/m³|870\nC_d Flow factor||0.62','A Hole area|mm²|PI/4*d^2\nv Jet speed|m/s|sqrt(2*dp*100000/rho)\nQ Flow|L/min|C_d*A/1000000*v*60000\nP Power turned into heat|kW|dp*Q/600',{fig:'orif',key:['Q','v','P']});
D3('hyd','kv',GL,'Valve flow factor Kv','','Q Flow|L/min|100\ndp Pressure drop|bar|1.5\ns Density compared with water||0.87','K_v Kv needed|m³/h|Q*0.06*sqrt(s/dp)\nC_v Cv needed|US gal/min|1.156*K_v',{key:['K_v','C_v']});
D3('hyd','acc',GS,'Accumulator','A gas bottle that stores oil under pressure.','V_u Oil wanted from it|L|3\np_1 Lowest pressure|bar|120\np_2 Highest pressure|bar|200\nn_g Gas factor||1.4|1.4=Fast (adiabatic),1.2=Medium,1=Slow (isothermal)','p_0 Gas filling pressure|bar|0.9*p_1\nV_0 Accumulator size|L|V_u/(((p_0+1)/(p_1+1))^(1/n_g)-((p_0+1)/(p_2+1))^(1/n_g))',{fig:'acc',key:['p_0','V_0']});
D3('hyd','tank',GS,'Tank and oil heat','','Q Pump flow|L/min|60\nP_i Pump power|kW|15\neta System efficiency|%|75\nk Heat transfer of the tank|W/m²·K|12\nT_a Air temperature|°C|35','V Tank size, 4 minutes of flow|L|4*Q\nA Tank surface|m²|0.06*V^(2/3)\nP_h Heat made|kW|P_i*(1-eta/100)\nP_t Heat the tank can give away at 60 °C|kW|k*A*(60-T_a)/1000\nP_c Cooler needed|kW|max(0,P_h-P_t)',{fig:'tank',key:['V','P_h','P_t','P_c'],chk:[['P_c>0','warn','The tank alone cannot cool the oil. Add a cooler of about {P_c} kW.','The tank can cool the oil.']]});
D3('hyd','wpump',GW,'Water pump power','','Q Flow|m³/h|50\nH Total head|m|30\neta Pump efficiency|%|72\nrho Density|kg/m³|1000','P_w Water power|kW|rho*G*Q/3600*H/1000\nP Shaft power|kW|P_w/(eta/100)\nP_m Next standard motor|kW|stdmotor(1.1*P)',{fig:'wpump',key:['P_w','P','P_m']});
D3('hyd','npsh',GW,'Suction height check (NPSH)','Keeps a pump away from cavitation.','p_a Air pressure|kPa|101.3\np_v Vapour pressure (water 20 °C: 2.34)|kPa|2.34\nz Pump above the water|m|3\nh_f Loss in the suction pipe|m|1\nN_r NPSH the pump needs|m|3.5\nrho Density|kg/m³|998','N_a NPSH available|m|(p_a-p_v)*1000/(rho*G)-z-h_f\ndN Spare height|m|N_a-N_r\nz_m Highest pump position|m|z+N_a-N_r-0.5',{fig:'wpump',key:['N_a','dN','z_m'],chk:[['dN<0.5','bad','Too little spare height. The pump can cavitate. Put it lower or use a larger suction pipe.','Enough spare height: {dN} m.']]});
D3('hyd','aff',GW,'Pump at another speed (affinity laws)','','N_1 Old speed|rpm|1450\nN_2 New speed|rpm|1750\nQ_1 Old flow|m³/h|50\nH_1 Old head|m|30\nP_1 Old power|kW|5.7','k Speed factor||N_2/N_1\nQ_2 New flow|m³/h|Q_1*k\nH_2 New head|m|H_1*k^2\nP_2 New power|kW|P_1*k^3',{key:['Q_2','H_2','P_2']});
D3('hyd','bern',GW,'Bernoulli: pressure at another point','','p_1 Pressure at point 1|bar|3\nd_1 Pipe at point 1|mm|100\nd_2 Pipe at point 2|mm|50\nQ Flow|L/min|900\nz_1 Height of point 1|m|0\nz_2 Height of point 2|m|2\nh_f Losses between|m|0.5\nrho Density|kg/m³|1000','v_1 Speed at 1|m/s|Q/60000/(PI/4*(d_1/1000)^2)\nv_2 Speed at 2|m/s|Q/60000/(PI/4*(d_2/1000)^2)\np_2 Pressure at 2|bar|p_1+rho*((v_1^2-v_2^2)/2+G*(z_1-z_2-h_f))/100000',{fig:'bern',key:['v_1','v_2','p_2'],chk:[['p_2<-0.9','bad','The pressure is too low. Water would boil there (cavitation).']]});
D3('hyd','gate',GW,'Water force on a gate or wall','Upright flat wall under water.','b Width|m|3\nh Height of the gate|m|2\ny Water above the top edge|m|1\nrho Density|kg/m³|1000','A Area|m²|b*h\nh_c Depth of the middle|m|y+h/2\nF Force|kN|rho*G*h_c*A/1000\nh_p Depth where the force acts|m|h_c+b*h^3/12/(h_c*A)',{fig:'gate',key:['F','h_c','h_p']});
D3('hyd','hammer',GW,'Water hammer','Pressure jump when a valve closes fast.','L Pipe length|m|500\nd Inside diameter|mm|200\nt_w Wall thickness|mm|6\nv Flow speed|m/s|2\nK_f Stiffness of the water|GPa|2.15\nE Stiffness of the pipe|GPa|206\nrho Density|kg/m³|1000\nt_c Closing time|s|0.5','a Speed of the pressure wave|m/s|sqrt(K_f*1000000000/rho/(1+K_f/E*d/t_w))\nt_r Time for the wave to return|s|2*L/a\ndp Pressure jump|bar|t_c<=t_r ? rho*a*v/100000 : rho*2*L*v/t_c/100000',{fig:'pipe',key:['a','t_r','dp'],chk:[['t_c<=t_r','warn','The valve closes faster than {t_r} s, so the full pressure jump comes. Close it more slowly.','The valve closes slowly enough to lower the jump.']]});
D3('hyd','mann',GW,'Open channel (Manning)','Rectangular channel.','b Width|m|2\ny Water depth|m|0.8\nn Roughness||0.013|0.013=Smooth concrete,0.017=Brick,0.025=Earth,0.035=Earth with stones and weed\nS Fall|m per 1000 m|1','A Flow area|m²|b*y\nR_h Hydraulic radius|m|A/(b+2*y)\nv Speed|m/s|R_h^(2/3)*sqrt(S/1000)/n\nQ Flow|m³/s|A*v\nF_r Froude number||v/sqrt(G*y)',{fig:'chan',key:['v','Q','F_r'],chk:[['F_r>1','warn','Fast flow (supercritical).','Calm flow (subcritical).']]});
D3('hyd','turb',GW,'Water turbine power','','Q Flow|m³/s|5\nH Height of the water|m|40\neta Efficiency|%|88\nN Turbine speed|rpm|375','P Power|kW|1000*G*Q*H*eta/100/1000\nN_s Specific speed||N*sqrt(P)/H^1.25\nE Energy in one day|MWh|P*24/1000',{fig:'turb',key:['P','N_s','E'],chk:[['N_s<35','info','Pelton wheel suits this specific speed.'],['N_s>=35','info','Specific speed 35 to 60 suits a multi jet Pelton wheel, 60 to 300 a Francis turbine, above 300 a Kaplan turbine.']]});
