/* ================= the gear book ================= */
var BOOK_GEAR=[
{id:'basics',t:'What a gear does',b:[
 ['p','A gear is a wheel with teeth. Two gears push each other tooth by tooth, so they cannot slip like a belt. A gear pair does three jobs: it changes the speed, it changes the torque (turning force), and it changes the direction of turning.'],
 ['fig','pair'],
 ['h','The ratio'],
 ['p','Where the two gears touch, both have the same surface speed. This one fact gives the whole theory of ratio.'],
 ['d','Where the ratio formula comes from',['Surface speed of gear 1 is v = π d<sub>1</sub> n<sub>1</sub>. Surface speed of gear 2 is v = π d<sub>2</sub> n<sub>2</sub>.','They are equal at the touching point: π d<sub>1</sub> n<sub>1</sub> = π d<sub>2</sub> n<sub>2</sub>.','So [[n<sub>1</sub>|n<sub>2</sub>]] = [[d<sub>2</sub>|d<sub>1</sub>]]. The diameter is d = m z and both gears have the same m, so m cancels.']],
 ['f','i = [[n<sub>1</sub>|n<sub>2</sub>]] = [[d<sub>2</sub>|d<sub>1</sub>]] = [[z<sub>2</sub>|z<sub>1</sub>]]','n is speed in rpm, d is pitch diameter, z is number of teeth.'],
 ['h','Torque grows when speed falls'],
 ['d','Torque from power',['Power is torque × angular speed: P = T ω, and ω = [[2 π n|60]].','A gear pair does not make power. Except for small losses, power in = power out: T<sub>1</sub> n<sub>1</sub> η = T<sub>2</sub> n<sub>2</sub>.','So T<sub>2</sub> = T<sub>1</sub> [[n<sub>1</sub>|n<sub>2</sub>]] η = T<sub>1</sub> i η.']],
 ['f','T<sub>2</sub> = T<sub>1</sub> i η       T = [[9550 P|n]]','T in N·m, P in kW, n in rpm. The number 9550 is 60000 ÷ 2π.'],
 ['x','Example',['A 5.5 kW motor turns at 1450 rpm. T<sub>1</sub> = 9550 × 5.5 ÷ 1450 = 36.2 N·m.','With i = 4 and η = 0.98 the output is 362.5 rpm and 36.2 × 4 × 0.98 = 142 N·m.']]]},
{id:'names',t:'Parts of a tooth and the module',b:[
 ['p','The module m is the size of the tooth. It is the pitch diameter divided by the number of teeth. Gears that touch each other must have the same module and the same pressure angle.'],
 ['fig','names'],
 ['t',['Name','Symbol','Size for a standard spur gear'],[['Pitch diameter','d','m z'],['Addendum, tooth height above the pitch circle','h<sub>a</sub>','m'],['Dedendum, tooth depth below the pitch circle','h<sub>f</sub>','1.25 m'],['Whole depth','h','2.25 m'],['Outside diameter (OD)','d<sub>a</sub>','m (z + 2)'],['Root diameter','d<sub>f</sub>','m (z − 2.5)'],['Base diameter','d<sub>b</sub>','d cos α'],['Circular pitch','p','π m'],['Tooth thickness on the pitch circle','s','π m ÷ 2']]],
 ['d','Why d = m z',['Walk once around the pitch circle. The length is π d. You pass z teeth and each one takes one pitch p, so π d = z p.','The pitch would always contain π. To get clean numbers we define m = p ÷ π.','Then π d = z π m, and d = m z.']],
 ['d','Why OD = m (z + 2)',['The tooth stands one module above the pitch circle, on both sides of the centre.','d<sub>a</sub> = d + 2 h<sub>a</sub> = m z + 2 m = m (z + 2).']],
 ['p','The extra 0.25 m in the root is clearance. It keeps the tip of one gear away from the bottom of the other and leaves room for oil.'],
 ['h','Inch gears'],
 ['f','m = [[25.4|DP]]','DP is diametral pitch, the number of teeth for each inch of pitch diameter.']]},
{id:'involute',t:'The involute curve',b:[
 ['p','Nearly all gears use the involute curve for the tooth side. Wrap a string around a circle, hold it tight and unwind it. The end of the string draws an involute. The circle is called the base circle.'],
 ['fig','involute'],
 ['d','Equation of the curve',['Let the string leave the base circle at angle t (radians). The straight part of the string is as long as the arc it came from: length = r<sub>b</sub> t.','The touching point is at (r<sub>b</sub> cos t, r<sub>b</sub> sin t). The string runs at a right angle to the radius.','Go back along the string by r<sub>b</sub> t: x = r<sub>b</sub> cos t + r<sub>b</sub> t sin t, and y = r<sub>b</sub> sin t − r<sub>b</sub> t cos t.']],
 ['f','x = r<sub>b</sub> (cos t + t sin t)       y = r<sub>b</sub> (sin t − t cos t)','This is the curve used in SolidWorks and NX.'],
 ['d','Radius and angle on the curve',['The distance from the centre: r² = r<sub>b</sub>² + (r<sub>b</sub> t)², so r = r<sub>b</sub> √(1 + t²).','Turn it around and you get the t value for any radius: t = √((r ÷ r<sub>b</sub>)² − 1).','The angle between the radius and the tooth side at that point is α, with cos α = r<sub>b</sub> ÷ r and tan α = t.','The point has turned by t − α from the start of the curve. This angle has its own name, the involute function.']],
 ['f','inv α = tan α − α','α in radians. For 20° it is 0.014904.'],
 ['h','Why the involute is so good'],
 ['p','The law of gearing says: for a steady speed, the line square to both tooth sides at the touching point must always cross the centre line at the same place. For an involute that line is the string itself, and it always touches the base circle. With two gears it is the common tangent of both base circles, one fixed line. So the ratio is constant.'],
 ['p','There is a second gift. If the shafts are mounted a little too far apart, the ratio still stays exact, because it depends only on the base circles.'],
 ['f','i = [[r<sub>b2</sub>|r<sub>b1</sub>]]','']]},
{id:'pressure',t:'Pressure angle and base circle',b:[
 ['p','The pressure angle α is the angle between the push of the teeth and the direction of movement at the pitch point. The world standard is 20°. Old gears often have 14.5°.'],
 ['fig','action'],
 ['d','Base diameter',['The line of action touches the base circle at a right angle to the radius r<sub>b</sub>.','The angle between that radius and the centre line is α, and the centre line distance to the pitch point is r.','So r<sub>b</sub> = r cos α, and d<sub>b</sub> = d cos α.']],
 ['f','d<sub>b</sub> = d cos α       p<sub>b</sub> = π m cos α','p<sub>b</sub> is the base pitch, the distance between teeth along the line of action.'],
 ['t',['Pressure angle','What it means'],[['14.5°','Quiet, less force on the bearings, weak root, needs 32 teeth or more to avoid undercut'],['20°','The normal choice. 17 teeth or more without undercut'],['25°','Strong root for heavy load, more bearing force, more noise']]]]},
{id:'widths',t:'Tooth thickness and the W1 to W4 method',b:[
 ['p','To draw a gear you must know how wide the gap between two teeth is at each height. The width method is simple: calculate four gap widths, W1 to W4, on four circles. Mark them, join them, and the gap is ready.'],
 ['fig','names'],
 ['t',['Width','Circle'],[['W1','tip circle (OD)'],['W2','pitch circle'],['W3','base circle'],['W4','root circle']]],
 ['d','Half tooth angle at any circle',['On the pitch circle tooth and gap share the pitch equally. Half a tooth therefore takes ψ = [[π|2 z]] (90° ÷ z).','When you move up from the pitch circle, the tooth side turns away by the change of the involute function.','So at radius r: ψ<sub>r</sub> = [[π|2 z]] + inv α − inv α<sub>r</sub>, with cos α<sub>r</sub> = r<sub>b</sub> ÷ r.']],
 ['d','From the angle to the width W',['One tooth and one gap together take the angle 2π ÷ z. Half of a gap takes θ<sub>r</sub> = [[π|z]] − ψ<sub>r</sub>.','Draw two radii at −θ and +θ. They end r apart from the centre. The straight distance between the ends is 2 r sin θ = D sin θ.']],
 ['f','W = D sin θ       θ = [[π|z]] − ψ − inv α + inv α<sub>r</sub>','At the base circle and below it inv α<sub>r</sub> is 0. There the side is a straight line to the centre.'],
 ['f','x = [[W|2]]       y = r cos θ','The point to mark in your sketch, with the gap in the middle of the Y axis.'],
 ['p','With backlash each tooth is a little thinner, so θ grows by j<sub>t</sub> ÷ (2 d).'],
 ['x','Example: m = 3, z = 20, α = 20°, no backlash',['d = 60, d<sub>a</sub> = 66, d<sub>b</sub> = 56.382, inv 20° = 0.014904.','Pitch circle: θ = 9° − 4.5° = 4.5°. W2 = 60 × sin 4.5° = 4.708 mm.','Tip circle: cos α<sub>1</sub> = 56.382 ÷ 66, α<sub>1</sub> = 31.32°, inv = 0.06186. θ = 4.5° + (0.06186 − 0.014904) × 57.296 = 7.190°. W1 = 66 × sin 7.190° = 8.261 mm.']]]},
{id:'mesh',t:'Two gears together',b:[
 ['f','a = [[d<sub>1</sub> + d<sub>2</sub>|2]] = [[m (z<sub>1</sub> + z<sub>2</sub>)|2]]','Centre distance for standard gears.'],
 ['fig','action'],
 ['h','Contact ratio'],
 ['p','Before one pair of teeth lets go, the next pair must already touch. The contact ratio tells how many pairs touch on average. Keep it at 1.2 or more.'],
 ['d','Contact ratio formula',['Teeth touch only on the line of action, and only between the two tip circles.','From the base point of gear 1 to its tip circle the line is √(r<sub>a1</sub>² − r<sub>b1</sub>²). For gear 2 it is √(r<sub>a2</sub>² − r<sub>b2</sub>²).','The full line between the two base points is a sin α. The two parts overlap, so the touching length is the sum minus a sin α.','Teeth follow each other along this line at the base pitch p<sub>b</sub>. Divide by it.']],
 ['f','ε = [[√(r<sub>a1</sub>² − r<sub>b1</sub>²) + √(r<sub>a2</sub>² − r<sub>b2</sub>²) − a sin α|π m cos α]]',''],
 ['h','Backlash'],
 ['p','Backlash is the small free space between the teeth. It gives room for oil, heat and small errors. Too little and the gears jam and run hot. Too much and they knock when the direction changes.'],
 ['f','j<sub>n</sub> = [[2|3]] (0.06 + 0.0005 a + 0.03 m)','A normal minimum value in mm for industrial gears (from ISO/TR 10064-2).'],
 ['f','j<sub>t</sub> = [[j<sub>n</sub>|cos α cos β]]','The same backlash measured along the pitch circle.']]},
{id:'shift',t:'Undercut and profile shift',b:[
 ['p','A gear with few teeth has a problem. The cutter eats into the root and the tooth becomes thin at the bottom. This is undercut.'],
 ['d','Smallest number of teeth',['A gear is cut by a rack shape. Its straight side works correctly only up to the point where the line of action touches the base circle.','That point is r sin² α below the pitch line. The rack tip goes one module below the pitch line.','So we need m ≤ r sin² α = [[m z|2]] sin² α, which gives z ≥ 2 ÷ sin² α.']],
 ['f','z<sub>min</sub> = [[2 (1 − x)|sin² α]]','For 20° and x = 0 it is 17.1. In practice 14 teeth is still accepted for light work.'],
 ['h','Profile shift'],
 ['p','Move the cutter outward by x × m while cutting. The gear gets a bigger OD, a thicker root and no undercut. Move it inward and the opposite happens. The number x is the profile shift factor.'],
 ['f','d<sub>a</sub> = m (z + 2 + 2 x)       x = [[OD − m z|2 m]] − 1','With the second formula you can find x of an old gear from its OD. For a helical gear use m z ÷ cos β in place of m z.'],
 ['d','Tooth thickness with shift',['The cutter side leans by α. Moving it out by x m opens the tooth by x m tan α on each side.','So s = [[π m|2]] + 2 x m tan α, and the half tooth angle becomes ψ = [[π ÷ 2 + 2 x tan α|z]].']],
 ['f','inv α<sub>w</sub> = inv α + [[2 (x<sub>1</sub> + x<sub>2</sub>) tan α|z<sub>1</sub> + z<sub>2</sub>]]       a = [[m (z<sub>1</sub> + z<sub>2</sub>)|2]] · [[cos α|cos α<sub>w</sub>]]','Centre distance of shifted gears. If x<sub>1</sub> = −x<sub>2</sub> the centre distance does not change.'],
 ['x','Real example: gear with 83 teeth and OD 510 mm',['It is from a crane gearbox: module 6, β = 8.11° (cos β = 0.99).','Standard OD = 6 × (83 ÷ 0.99 + 2) = 515.03 mm. The measured OD is 510 mm.','x = (510 − 515.03) ÷ (2 × 6) = −0.419. The 16 tooth pinion has x = +0.419, so the centre distance stays 300 mm.']]]},
{id:'helical',t:'Helical and herringbone gears',b:[
 ['p','On a helical gear the teeth follow a screw line. A tooth starts to touch at one end and the contact moves across the width. The gear runs quietly and carries more load. The price is a push along the shaft.'],
 ['fig','helix'],
 ['h','Two sets of sizes'],
 ['p','The cutter works square to the tooth. This is the normal section, with m<sub>n</sub> and α<sub>n</sub>. The circle you see from the front is the transverse section, with m<sub>t</sub> and α<sub>t</sub>. The drawing of the gap on the front face must use the transverse values.'],
 ['d','Transverse module',['Unroll the pitch cylinder. Tooth lines are straight and lean by β.','The normal pitch p<sub>n</sub> = π m<sub>n</sub> is the short distance between lines. The distance along the circle is longer: p<sub>t</sub> = p<sub>n</sub> ÷ cos β.','Divide by π: m<sub>t</sub> = m<sub>n</sub> ÷ cos β.']],
 ['f','d = [[m<sub>n</sub> z|cos β]]       OD = m<sub>n</sub> ([[z|cos β]] + 2)       tan α<sub>t</sub> = [[tan α<sub>n</sub>|cos β]]',''],
 ['d','Lead, the pitch of the CAD helix',['Unroll one full turn of the tooth line. It makes a triangle: one side is π d, the other side is the lead L, and the angle at the axis is β.','tan β = [[π d|L]], so L = [[π d|tan β]].']],
 ['f','L = [[π d|tan β]]       turns = [[b|L]]','L is large. For the 83 tooth gear above it is 11090 mm, so a 122 mm wide gear uses only 0.011 of a turn.'],
 ['h','Hand and overlap'],
 ['p','Two helical gears on parallel shafts need opposite hands: one right, one left. In a gearbox with two stages give both gears on the middle shaft the same hand. Then their axial forces push against each other.'],
 ['f','F<sub>a</sub> = F<sub>t</sub> tan β       ε<sub>β</sub> = [[b sin β|π m<sub>n</sub>]]','Make the overlap ε<sub>β</sub> at least 1 for a really smooth run.'],
 ['t',['Angle β','Use'],[['8° to 15°','Industrial and crane gearboxes. Small axial force, normal bearings'],['15° to 25°','Vehicle and machine tool gears. Quiet'],['25° to 45°','Herringbone gears, where the axial force cancels']]],
 ['h','Virtual teeth'],
 ['f','z<sub>v</sub> = [[z|cos³ β]]','A helical tooth is as strong as a tooth of a spur gear with z<sub>v</sub> teeth. Use z<sub>v</sub> for strength and for choosing a milling cutter.'],
 ['p','A herringbone gear is two helical gears of opposite hand side by side. The axial forces cancel. Often there is a groove in the middle so the cutter can run out.']]},
{id:'rackring',t:'Rack and internal gears',b:[
 ['h','Rack'],
 ['p','Let the diameter of a gear grow without end. The pitch circle becomes a straight line and the involute becomes a straight side that leans by α. That is a rack.'],
 ['f','s = π m z       v = [[π d n|60000]]       F = [[2000 T|d]]','Travel for one turn in mm, speed in m/s, force in N.'],
 ['h','Internal gear'],
 ['p','The teeth are on the inside of a ring. The gap of an internal gear has the same shape as a tooth of a normal gear. Both gears turn in the same direction and the drive is short and strong.'],
 ['fig','ring'],
 ['f','a = [[m (z<sub>2</sub> − z<sub>1</sub>)|2]]       tip Ø = m (z<sub>2</sub> − 2)       root Ø = m (z<sub>2</sub> + 2.5)',''],
 ['p','Keep at least 9 or 10 teeth difference between ring and pinion, or the tips hit each other.']]},
{id:'bevel',t:'Bevel gears',b:[
 ['p','Bevel gears join shafts that cross at one point, mostly at 90°. The pitch surfaces are two cones that roll on each other. Both cones have their tip at the same point, the apex.'],
 ['fig','bevel'],
 ['d','Cone angles',['Both cones share the line R from the apex to the big end: r<sub>1</sub> = R sin δ<sub>1</sub>, r<sub>2</sub> = R sin δ<sub>2</sub>.','Divide: [[z<sub>2</sub>|z<sub>1</sub>]] = [[sin δ<sub>2</sub>|sin δ<sub>1</sub>]], with δ<sub>2</sub> = Σ − δ<sub>1</sub>.','Expand the sine and solve for δ<sub>1</sub>.']],
 ['f','tan δ<sub>1</sub> = [[sin Σ|z<sub>2</sub> ÷ z<sub>1</sub> + cos Σ]]','For 90° this is tan δ<sub>1</sub> = z<sub>1</sub> ÷ z<sub>2</sub>.'],
 ['p','Tredgold\'s method gives the tooth shape. Open the back cone flat. It becomes part of a normal spur gear with radius r<sub>v</sub> = r ÷ cos δ and with z<sub>v</sub> = z ÷ cos δ teeth. Draw the tooth there.'],
 ['f','R = [[d|2 sin δ]]       OD = d + 2 m cos δ       b ≤ [[R|3]]','']]},
{id:'worm',t:'Worm gears',b:[
 ['p','A worm is a screw that turns a wheel. One turn of a single start worm moves the wheel by one tooth, so high ratios fit in one stage.'],
 ['f','i = [[z<sub>2</sub>|z<sub>1</sub>]]       tan γ = [[z<sub>1</sub>|q]] = [[lead|π d<sub>1</sub>]]       a = [[m (q + z<sub>2</sub>)|2]]','z<sub>1</sub> is the number of starts, q = d<sub>1</sub> ÷ m is the diameter factor, γ is the lead angle.'],
 ['d','Efficiency',['The worm is a screw. Unroll it: a slope with angle γ.','The normal force F<sub>n</sub> makes friction μ F<sub>n</sub> along the slope.','Useful push on the wheel: F<sub>n</sub> (cos α<sub>n</sub> cos γ − μ sin γ). Push needed at the worm: F<sub>n</sub> (cos α<sub>n</sub> sin γ + μ cos γ).','Efficiency = useful work ÷ work put in. For one turn, the ratio of the two paths is tan γ.']],
 ['f','η = tan γ [[cos α<sub>n</sub> − μ tan γ|cos α<sub>n</sub> tan γ + μ]]',''],
 ['p','When γ is smaller than the friction angle, the wheel cannot turn the worm back. This is self locking. Vibration can release it, so a lift or a crane always needs a real brake.'],
 ['p','Use a hard steel worm and a bronze wheel. The sliding makes heat, so check the oil temperature.']]},
{id:'planet',t:'Planetary gears',b:[
 ['p','A sun gear in the middle, planets around it, and a ring outside. The planets sit on a carrier. The load is shared, so the set is small and strong.'],
 ['fig','planet'],
 ['d','Ratio with the ring fixed (Willis)',['Sit on the carrier and look. From there all axes stand still and it is a normal gear train.','Seen from the carrier: [[n<sub>s</sub> − n<sub>c</sub>|n<sub>r</sub> − n<sub>c</sub>]] = −[[z<sub>r</sub>|z<sub>s</sub>]].','The ring is fixed, n<sub>r</sub> = 0: n<sub>s</sub> − n<sub>c</sub> = [[z<sub>r</sub>|z<sub>s</sub>]] n<sub>c</sub>.','So n<sub>s</sub> ÷ n<sub>c</sub> = 1 + z<sub>r</sub> ÷ z<sub>s</sub>.']],
 ['f','i = 1 + [[z<sub>r</sub>|z<sub>s</sub>]]       z<sub>r</sub> = z<sub>s</sub> + 2 z<sub>p</sub>',''],
 ['h','Three rules for the teeth'],
 ['l',['Same centre distance: z<sub>r</sub> = z<sub>s</sub> + 2 z<sub>p</sub>.','Planets can be put in at equal steps: (z<sub>s</sub> + z<sub>r</sub>) ÷ N is a whole number.','Planets do not touch: (z<sub>s</sub> + z<sub>p</sub>) sin(180° ÷ N) is larger than z<sub>p</sub> + 2.']]]},
{id:'trains',t:'Gear trains and gearboxes',b:[
 ['h','Simple train'],
 ['fig','train'],
 ['p','All gears are in one line and each touches the next. The middle gears are called idlers. They change the direction and fill a distance, but not the ratio.'],
 ['d','Why idlers cancel',['i = [[z<sub>2</sub>|z<sub>1</sub>]] × [[z<sub>3</sub>|z<sub>2</sub>]] × [[z<sub>4</sub>|z<sub>3</sub>]]. Every middle gear stands once above and once below the line.','What is left: i = [[z<sub>last</sub>|z<sub>first</sub>]].']],
 ['p','An idler tooth is bent to both sides in every turn. It may carry only about 70 % of the normal load.'],
 ['h','Compound train, the gearbox'],
 ['p','Two gears sit on the same shaft. Now the ratios multiply.'],
 ['f','i = i<sub>1</sub> × i<sub>2</sub> × i<sub>3</sub> …',''],
 ['t',['Total ratio','Stages for spur or helical'],[['up to 6','1'],['6 to 35','2'],['35 to 200','3'],['more than 200','4, or use a worm']]],
 ['p','Give the first stage a slightly larger ratio than the last one. The first stage has the small torque, so its big gear costs little.'],
 ['x','Real example: crane gearbox, 500 mm centres',['Stage 1: 14 and 85 teeth, module 4, a = 200 mm. Stage 2: 16 and 83 teeth, module 6, a = 300 mm. β = 8.11° in both.','i = (85 ÷ 14) × (83 ÷ 16) = 6.071 × 5.188 = 31.5.','A 970 rpm motor gives 970 ÷ 31.5 = 30.8 rpm at the drum.','You can load this gearbox in the app: Helical, Gear Drawing, CAD, Gear box, Example.']]]},
{id:'forces',t:'Forces, shafts and keys',b:[
 ['d','Tangential force',['Torque is force × radius: T = F<sub>t</sub> r.','With T in N·m and d in mm: F<sub>t</sub> = 2000 T ÷ d.']],
 ['f','F<sub>t</sub> = [[2000 T|d]]       F<sub>r</sub> = F<sub>t</sub> tan α       F<sub>a</sub> = F<sub>t</sub> tan β','Tangential force turns the gear. Radial force pushes the shafts apart. Axial force pushes along the shaft.'],
 ['d','Shaft diameter from torque',['The stress in a round shaft from torque is τ = [[16 T|π d³]].','Set τ to a safe value and solve for d. With T in N·m multiply by 1000.','This app uses τ = 30 MPa, adds 5 % for the keyway and takes the next standard size.']],
 ['f','d<sub>s</sub> = ([[16 T × 1000|π τ]])<sup>1/3</sup>',''],
 ['p','If a load also bends the shaft with moment M, use T<sub>e</sub> = √((1.5 M)² + T²) in place of T. For a load F in the middle of a bearing span L the moment is M = F L ÷ 4.'],
 ['f','L<sub>key</sub> = [[2000 T|d<sub>s</sub> (h − t<sub>1</sub>) 80]]','The key side may take about 80 MPa of pressure.']]},
{id:'strength',t:'Tooth strength',b:[
 ['p','A gear can fail in two main ways: the tooth breaks at the root (bending), or the surface gets small holes (pitting). Both must be checked.'],
 ['h','Bending: the Lewis equation'],
 ['fig','lewis'],
 ['d','How Lewis found it',['Treat the tooth as a short beam fixed at the root. The full force F<sub>t</sub> acts at the tip, at height h above the weak section. The section is b wide and t thick.','Bending stress = moment ÷ section modulus: σ = [[F<sub>t</sub> h|b t² ÷ 6]] = [[6 F<sub>t</sub> h|b t²]].','So F<sub>t</sub> = σ b [[t²|6 h]]. Multiply and divide by the pitch p: F<sub>t</sub> = σ b p ([[t²|6 h p]]).','The part in brackets has only the shape in it. Lewis called it y, the form factor. For 20° full depth teeth y = 0.154 − 0.912 ÷ z.']],
 ['f','F<sub>b</sub> = σ<sub>b</sub> b π m y C<sub>v</sub>       S<sub>F</sub> = [[F<sub>b</sub>|F<sub>t</sub> K<sub>s</sub>]]','C<sub>v</sub> is the speed factor (Barth), K<sub>s</sub> is the service factor for shocks.'],
 ['f','C<sub>v</sub> = [[3|3 + v]] for spur       C<sub>v</sub> = [[6.1|6.1 + v]] for helical','v is the pitch line speed in m/s.'],
 ['h','Surface: the Hertz equation'],
 ['d','Contact stress of two teeth',['Hertz solved the pressure between two round bars: σ<sub>H</sub> = Z<sub>E</sub> √([[F|b ρ]]). Z<sub>E</sub> holds the elasticity of the two materials (189.8 for steel on steel) and ρ is the combined radius.','At the pitch point the tooth sides have the radii ρ<sub>1</sub> = r<sub>1</sub> sin α and ρ<sub>2</sub> = r<sub>2</sub> sin α. Together: [[1|ρ]] = [[2|d<sub>1</sub> sin α]] · [[i + 1|i]].','The force square to the surface is F = F<sub>t</sub> ÷ cos α. Put both in and collect the angles in Z<sub>H</sub> = √([[2|sin α cos α]]).']],
 ['f','σ<sub>H</sub> = Z<sub>E</sub> Z<sub>H</sub> Z<sub>ε</sub> √([[F<sub>t</sub> K<sub>s</sub> (i + 1)|b d<sub>1</sub> i]])       S<sub>H</sub> = [[σ<sub>H allowed</sub>|σ<sub>H</sub>]]','For 20° Z<sub>H</sub> = 2.495. Z<sub>ε</sub> counts that more than one pair of teeth shares the load.'],
 ['p','What to change: a bigger module helps bending. A bigger diameter or harder steel helps the surface. More width helps both, but keep the width below the pinion diameter.'],
 ['p','These are the classic design equations. They are good for choosing sizes. For a crane, a lift or anything where people can be hurt, a qualified engineer must check the final design to the standard (ISO 6336 or AGMA 2001).']]},
{id:'design',t:'How to design a gear drive',b:[
 ['p','This is the same way the Real design form in this app works.'],
 ['l',['Write down input speed, output speed and the load. Find the ratio i = n<sub>1</sub> ÷ n<sub>2</sub>.','Find the output torque from the load: T = F × R ÷ 1000. Divide by i and by the efficiency to get the input torque.','Choose the type. Parallel shafts: helical. Crossing shafts: bevel. High ratio in small space: worm or planetary.','Choose the number of stages and split the ratio.','Choose the material and the service factor.','Take a pinion with 17 to 25 teeth. Find the shaft size from the torque, because the pinion must be larger than its shaft.','Try modules from small to large until bending and surface are safe.','Round the teeth to whole numbers and check the real ratio.','Check contact ratio, undercut, tip thickness, clearance between gears and shafts.','Make the drawing with all values and the tolerance.']],
 ['t',['Choice','Good starting value'],[['Pinion teeth','17 to 25. Prefer no common factor with the wheel'],['Face width','8 to 12 × m for spur, 10 to 16 × m for helical'],['Helix angle','8° to 20°'],['Bending safety','1.25 or more, 1.5 to 2 for hoists'],['Surface safety','1.0 or more, 1.2 for hoists'],['Efficiency','0.98 for each spur or helical stage'],['Pitch line speed','spur up to 10 m/s, helical up to 25 m/s']]]]},
{id:'make',t:'Making and measuring',b:[
 ['h','Making'],
 ['l',['Milling with a form cutter: one gap at a time with a dividing head. Good for repair work.','Hobbing: a screw shaped cutter and the blank turn together. The normal way for spur, helical and worm wheels.','Shaping: a cutter like a gear moves up and down. It can cut internal gears and gears close to a shoulder.','Grinding after hardening: for quiet and fast gears.','3D printing and molding: for light loads. Give printed gears about 0.1 to 0.2 mm more backlash.']],
 ['h','Measuring over teeth'],
 ['p','Put a caliper over k teeth. The two jaws touch the tooth sides and the distance runs along a line that touches the base circle. So small errors of the OD do not matter.'],
 ['d','Span formula',['Between the jaws there are k − 1 base pitches and one tooth thickness on the base circle.','The base pitch is π m cos α. The base thickness is m cos α ([[π|2]] + z inv α).','Add them up.']],
 ['f','W<sub>k</sub> = m cos α (π (k − 0.5) + z inv α) + 2 x m sin α','Choose k near z ÷ 9 + 0.5 for 20° spur gears.'],
 ['h','Find an unknown gear'],
 ['l',['Count the teeth and measure the OD.','For a spur gear m = OD ÷ (z + 2). It should be close to a standard module.','If it is not, the gear is helical or shifted. For a helical gear with standard teeth cos β = m z ÷ (OD − 2 m).','Measure the centre distance if you can. It is the best proof.','The tool "Identify a gear" in this app does these steps for you.']],
 ['h','How gears fail'],
 ['t',['What you see','Reason','What to do'],[['Broken tooth','Overload, shock, sharp root corner','Bigger module, root fillet, tougher steel'],['Small holes on the side (pitting)','Surface stress too high','Harder steel, larger diameter, thicker oil'],['Scratches in sliding direction (scuffing)','Oil film breaks','EP oil, better cooling'],['Even wear','Dirt, thin oil','Clean oil, seals'],['Contact only at one end','Shafts not parallel','Correct the alignment']]],
 ['h','Oil'],
 ['p','Up to about 12 m/s let the gears dip into the oil, one to three times the tooth height. Faster gears need an oil spray. ISO VG 220 is a common oil for helical gearboxes and VG 460 for worm drives. Follow the maker of the gearbox if there is a plate.']]},
{id:'cad',t:'Gears in CAD',b:[
 ['p','CAD programs do not know what a gear is. You give them one exact gap, cut it, and repeat it z times. There are two ways to draw the gap.'],
 ['h','Way 1: equation'],
 ['p','Turn the involute so that the gap is in the middle of the Y axis. φ is half of the gap angle at the base circle.'],
 ['f','X = r<sub>b</sub> (sin(φ + t) − t cos(φ + t))       Y = r<sub>b</sub> (cos(φ + t) + t sin(φ + t))','For the left side put a minus in front of X.'],
 ['f','φ = [[π|2 z]] − inv α       t<sub>1</sub> = √((r<sub>f</sub> ÷ r<sub>b</sub>)² − 1)       t<sub>2</sub> = √((r<sub>x</sub> ÷ r<sub>b</sub>)² − 1)','r<sub>x</sub> is a little larger than the outside radius, so the cut comes out clean. If the root is below the base circle, t<sub>1</sub> = 0.'],
 ['h','Way 2: widths'],
 ['p','Mark W1 to W4 and join them with a spline. It is quick and very close to the exact curve.'],
 ['h','SolidWorks and NX are different'],
 ['t',['','SolidWorks','NX'],[['Command','Equation Driven Curve, Parametric','Law Curve, By Equation'],['Variable t','from t<sub>1</sub> to t<sub>2</sub>','always 0 to 1'],['Angles in sin and cos','radians','degrees'],['Repeat','Circular Pattern','Pattern Feature']]],
 ['p','Helical gears use the same gap on the front face. Then sweep it along a helix with the lead L = π d ÷ tan β. Only a short piece of the helix is needed.']]},
{id:'tables',t:'Tables and symbols',b:[
 ['h','Standard modules (mm)'],['p','0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50'],
 ['h','Materials used in this app'],['tab','mats'],['h','Service factor K<sub>s</sub>'],['tab','loads'],['h','Keys'],['tab','keys'],
 ['h','Symbols'],['t',['Symbol','Meaning'],[['a','centre distance'],['b','face width'],['d, d<sub>a</sub>, d<sub>f</sub>, d<sub>b</sub>','pitch, outside, root and base diameter'],['F<sub>t</sub>, F<sub>r</sub>, F<sub>a</sub>','tangential, radial and axial force'],['i','ratio'],['j<sub>n</sub>, j<sub>t</sub>','backlash, normal and along the circle'],['L','lead of the helix'],['m, m<sub>n</sub>, m<sub>t</sub>','module, normal and transverse module'],['n','speed in rpm'],['T','torque'],['W1 to W4','gap widths'],['x','profile shift factor'],['z','number of teeth'],['α','pressure angle'],['β','helix angle'],['γ','lead angle of a worm'],['δ','cone angle of a bevel gear'],['ε','contact ratio'],['η','efficiency'],['θ','half gap angle'],['ψ','half tooth angle'],['σ<sub>H</sub>, σ<sub>b</sub>','contact stress, bending stress']]]]}
];
function bookTab(k){if(k=='mats')return {cols:['Material','Bending MPa','Contact MPa'],rows:MATS.map(function(m){return [m.name,m.sb,m.sh];})};
  if(k=='loads')return {cols:['K<sub>s</sub>','Kind of load'],rows:LOADS.map(function(l){return [l[0],l[1]];})};
  var p=0;return {cols:['Shaft Ø mm','Key b × h','Depth in shaft','Depth in gear'],rows:KEYS.map(function(q){var r=[(p?'over '+p+' to ':'up to ')+q[0],q[1]+' × '+q[2],f(q[3],1),f(q[4],1)];p=q[0];return r;})};}
function bookFig(k){if(k.indexOf('calc:')==0){var c=CBY[k.slice(5)],I={};c.ins.forEach(function(f){I[f.id]=f.v;});return calcFig(runCalc(c,I)).svg;}var G=function(z,i){return cylGeo({mn:3,z:z,aln:20,beta:0,x:0,bm:0,kb:0,jm:0});};
  function mk(z){return mkCyl('spur','Gear',G(z),{b:30,ds:16});}
  if(k=='names')return drawGap(mk(20));if(k=='pair')return drawTrain([evalMesh(G(18),G(36),{type:'spur',b:30})]).svg;
  if(k=='train'){var a=G(18),b=G(26),c=G(40);return drawTrain([evalMesh(a,b,{type:'spur',b:30}),evalMesh(b,c,{type:'spur',b:30})]).svg;}
  if(k=='ring')return meshFor(evalInternal({type:'internal',m:3,z1:20,z2:56,aln:20,b:30,bm:1,kb:0,jm:0,ds1:16,integral1:false},null)).svg;
  if(k=='planet')return meshFor(evalPlanet({type:'planet',m:2,zs:18,zp:21,N:3,aln:20,b:20,bm:1,kb:0,jm:0,ds1:16,ds2:20,integral1:false},null)).svg;
  if(k=='bevel')return meshFor(evalBevel({type:'bevel',m:3,z1:20,z2:40,Sigma:90,spiral:false,betam:35,aln:20,b:0,psi:8,bm:1,kb:0,jm:0,ds1:0,ds2:0,integral1:false},null)).svg;
  var W=620,H=340,s=svgOpen(W,H),i,t,ar=nextId();
  if(k=='involute'){var cx=230,cy=215,r=95,d='';s+=arrowDefs(ar)+cr(cx,cy,r,DWC.gray,1.6,'2,3')+cr(cx,cy,3,'#000',1,'','#000');for(i=0;i<=40;i++){t=i/40*1.75;d+=(i?' L':'M')+fx2(cx+r*(Math.sin(t)-t*Math.cos(t)))+','+fx2(cy-r*(Math.cos(t)+t*Math.sin(t)));}
    s+='<path d="'+d+'" fill="none" stroke="'+DWC.g1s+'" stroke-width="3"/>';t=1.25;var tx0=cx+r*Math.sin(t),ty0=cy-r*Math.cos(t),px=cx+r*(Math.sin(t)-t*Math.cos(t)),py=cy-r*(Math.cos(t)+t*Math.sin(t));
    s+='<line x1="'+fx(tx0)+'" y1="'+fx(ty0)+'" x2="'+fx(px)+'" y2="'+fx(py)+'" stroke="'+DWC.red+'" stroke-width="2.4"/>'+ln(cx,cy,tx0,ty0)+ln(cx,cy,px,py,DWC.blue,1.4)+ln(cx,cy,cx,cy-r,DWC.gray,1,'5,4')+cr(tx0,ty0,4,DWC.red,1.6,'','#fff')+cr(px,py,4.5,DWC.g1s,2,'','#fff')+tx(px+10,py-14,'end of the string',DWC.g1s,14,'start','bold')+tx((tx0+px)/2+16,(ty0+py)/2+8,'string = r_b × t',DWC.red,14)+tx(cx+50,cy-8,'r_b',null,14)+tx(cx+24,cy-34,'t',null,15,'middle','bold')+tx((cx+px)/2-14,(cy+py)/2,'r',DWC.blue,15,'end','bold')+tx(cx,cy+r+22,'base circle',null,13,'middle')+tx(cx-8,cy-r-10,'start',null,12.5,'end');return s+'</svg>';}
  if(k=='action'){var a0=20*R,r1=64,r2=104,x1=290,y1=0,cyA=100,cyB=cyA+r1+r2;s=svgOpen(W,400)+arrowDefs(ar);H=400;[[cyA,r1,1],[cyB,r2,-1]].forEach(function(q){s+=cr(x1,q[0],q[1],null,1.2,'9,3,2,3')+cr(x1,q[0],q[1]*Math.cos(a0),DWC.gray,1.2,'2,3')+cr(x1,q[0],q[1]*1.12,DWC.g1s,1.2)+cr(x1,q[0],3,'#000',1,'','#000');});
    var yp=cyA+r1,q1=[x1+r1*Math.cos(a0)*Math.sin(a0),cyA+r1*Math.cos(a0)*Math.cos(a0)],q2=[x1-r2*Math.cos(a0)*Math.sin(a0),cyB-r2*Math.cos(a0)*Math.cos(a0)];s+=ln(x1,20,x1,390,DWC.gray,1,'9,3,2,3')+ln(x1-190,yp,x1+190,yp,DWC.gray,1)+'<line x1="'+fx(q1[0]+(q1[0]-q2[0])*1.2)+'" y1="'+fx(q1[1]+(q1[1]-q2[1])*1.2)+'" x2="'+fx(q2[0]-(q1[0]-q2[0])*.9)+'" y2="'+fx(q2[1]-(q1[1]-q2[1])*.9)+'" stroke="'+DWC.red+'" stroke-width="2.4"/>'+ln(x1,cyA,q1[0],q1[1])+ln(x1,cyB,q2[0],q2[1])+cr(x1,yp,5,DWC.red,2,'','#fff');
    s+=tx(x1+196,yp+4,'movement',null,12.5)+tx(x1+148,yp-34,'line of action',DWC.red,14,'start','bold')+tx(x1+104,yp-12,'α = 20°',DWC.red,14)+tx(x1+12,yp+20,'pitch point',null,13)+tx(20,30,'solid: tip circle',DWC.g1s,12.5)+tx(20,48,'dash dot: pitch circle',null,12.5)+tx(20,66,'dotted: base circle',DWC.gray,12.5);return s+'</svg>';}
  if(k=='helix'){s=svgOpen(W,250)+arrowDefs(ar)+'<path d="M80,200 L520,200 L80,60 Z" fill="'+DWC.g1f+'" stroke="'+DWC.g1s+'" stroke-width="2.2"/>'+dimLine(ar,80,222,520,222,'',0)+tx(300,240,'lead L, along the axis',null,14,'middle')+dimLine(ar,60,200,60,60,'',0)+'<g transform="rotate(-90 48 130)">'+tx(48,130,'π d, once around',null,14,'middle')+'</g>'+tx(300,112,'tooth line, one full turn',DWC.g1s,14,'start','bold')+tx(420,192,'β',DWC.red,18,'middle','bold')+tx(610,30,'tan β = π d ÷ L',null,16,'end','bold');return s+'</svg>';}
  if(k=='lewis'){s+=arrowDefs(ar)+'<path d="M90,300 L90,270 Q205,262 222,215 Q236,130 268,60 L342,60 Q374,130 388,215 Q405,262 520,270 L520,300 Z" fill="'+DWC.g1f+'" stroke="'+DWC.g1s+'" stroke-width="2.2"/><path d="M305,60 Q250,130 214,238 M305,60 Q360,130 396,238" fill="none" stroke="'+DWC.blue+'" stroke-width="1.8" stroke-dasharray="6,4"/>'+dimLine(ar,214,238,396,238,'',0)+tx(305,232,'t',null,17,'middle','bold')+'<line x1="470" y1="60" x2="346" y2="60" stroke="'+DWC.red+'" stroke-width="3.4"/><path d="M342,60 L358,53 L358,67 Z" fill="'+DWC.red+'"/>'+tx(476,65,'F_t',DWC.red,18,'start','bold')+dimLine(ar,180,60,180,238,'',0)+tx(170,152,'h',null,17,'end','bold')+tx(24,26,'The dashed line is a beam with the same stress everywhere. It touches the tooth at the weak section.',null,12.5);return s+'</svg>';}
  return '';}
