/*
  ROBOTIC ARM CONTROLLER 3.0  -  works on NodeMCU (ESP8266) and ESP32
  --------------------------------------------------------------------------
  Made by Fahad Mahmood and Ubaidur Rahman, UR Frequency
  Special thanks to Claude AI

  4 servos: big base, shoulder, elbow, gripper.
  Gripper: one claw is fixed, the other claw is moved by the single servo.

  CONNECT
    1. Join Wi-Fi  "RoboticArm"   password  "arm12345"
    2. Open the Robotic Arm app (Android APK or Windows EXE).
       Without the app: open  http://192.168.4.1  in a browser.

  WIRING (signal wire)     NodeMCU     ESP32
    Base     (BIG servo)   D1          GPIO 25
    Shoulder               D2          GPIO 26
    Elbow                  D5          GPIO 27
    Gripper  (one servo)   D6          GPIO 33

    Servo red   -> + of a separate 5 V supply (5 A or more). NEVER the 3V3 pin.
    Servo brown -> - of that supply
    Board GND   -> - of that supply too (common ground is a must)
    1000 uF capacitor (10 V or higher) across the 5 V supply, near the servos.

  ARDUINO IDE
    NodeMCU : board "NodeMCU 1.0 (ESP-12E Module)"
    ESP32   : board "ESP32 Dev Module"
    Library : "WebSockets" by Markus Sattler   (Library Manager)
*/

#if defined(ESP8266)
  #include <ESP8266WiFi.h>
  #include <ESP8266WebServer.h>
  #include <Servo.h>
  typedef ESP8266WebServer PageServer;
#elif defined(ESP32)
  #include <WiFi.h>
  #include <WebServer.h>
  typedef WebServer PageServer;
#else
  #error "Select a NodeMCU (ESP8266) or ESP32 board in Tools > Board"
#endif
#include <WebSocketsServer.h>
#include <LittleFS.h>

// ====================== SETTINGS YOU MAY CHANGE ======================

const char WIFI_NAME[] = "RoboticArm";
const char WIFI_PASS[] = "arm12345";      // at least 8 characters

// For another arm, change JOINTS (1 to 8) and the table below.
// The app reads the joint names and builds its controls from them.
const uint8_t JOINTS = 4;

#if defined(ESP8266)
const uint8_t PIN_BASE = D1, PIN_SHOULDER = D2, PIN_ELBOW = D5, PIN_GRIPPER = D6;
#else
const uint8_t PIN_BASE = 25, PIN_SHOULDER = 26, PIN_ELBOW = 27, PIN_GRIPPER = 33;
#endif

struct Joint {
  const char *name;
  uint8_t  pin;
  uint16_t usMin, usMax;   // pulse width at 0 and 180 degrees
  float    maxSpeed;       // degrees per second at full stick, speed 100 %
  float    accel;          // degrees per second^2, lower = softer
  float    lo, hi, home;   // first-time limits; later set from the app
};

const Joint JOINT[JOINTS] = {
  // name       pin           usMin usMax  speed accel   lo   hi  home
  { "Base",     PIN_BASE,     500,  2400,   60,  150,    10, 170,  90 },  // BIG servo
  { "Shoulder", PIN_SHOULDER, 500,  2400,   60,  150,    10, 170,  90 },
  { "Elbow",    PIN_ELBOW,    500,  2400,   80,  200,    10, 170,  90 },
  { "Gripper",  PIN_GRIPPER,  500,  2400,   90,  300,    60, 120,  90 },  // one moving claw
};

// ====================== AUTO PROGRAMS =================================
// Two built-in programs. Each line is one position; the time between positions
// is worked out from the speed limits. Values: 0 = home, 1 = max limit,
// -1 = min limit. Claw: 1 = open, -1 = closed.
// From the app, either program can be replaced by your own recording.

struct Key { float base, shoulder, elbow, claw; };

const Key PROGRAM_1[] = {            // pick and place
  {  0,    0,    0,    1 },
  { -0.5,  0,    0,    1 },
  { -0.5, -0.4, -0.4,  1 },
  { -0.5, -0.4, -0.4, -1 },          // grip
  { -0.5,  0.1,  0,   -1 },
  {  0.5,  0.1,  0,   -1 },
  {  0.5, -0.4, -0.4, -1 },
  {  0.5, -0.4, -0.4,  1 },          // release
  {  0.5,  0.1,  0,    1 },
  {  0,    0,    0,    1 },
};

const Key PROGRAM_2[] = {            // wave
  {  0,    0,    0,    0 },
  { -0.4,  0.1,  0.3,  1 },
  {  0.4,  0.1,  0.3, -1 },
  {  0,   -0.2, -0.2,  1 },
  {  0,    0.1,  0.4, -1 },
  {  0,   -0.2, -0.2,  1 },
  {  0,    0,    0,    0 },
};

// ====================== INTERNAL CONSTANTS ===========================

const uint32_t STEP_MS       = 20;    // motion update, matches 50 Hz servo signal
const uint8_t  STEPS_PER_REC = 2;     // store one point every 40 ms
const uint16_t REC_MAX       = 9000 / JOINTS;  // 4 joints: 2250 x 40 ms = 90 seconds
const uint32_t STICK_TIMEOUT = 400;   // ms without stick data -> stop
const uint32_t REC_MS        = STEP_MS * STEPS_PER_REC;
const uint32_t FILE_MAGIC    = 0x41524D2D + JOINTS;

enum Mode : uint8_t { IDLE, RECORDING, TO_START, PLAYING };

// ====================== STATE ========================================

PageServer web(80);
WebSocketsServer ws(81);

struct Config {
  uint32_t magic;
  float    lo[JOINTS], hi[JOINTS], home[JOINTS];
  uint8_t  rev[JOINTS];
} cfg;

float pos[JOINTS];       // angle sent to the servo now
float vel[JOINTS];       // present speed, deg/s
float goal[JOINTS];      // where the joint is heading
float cap[JOINTS];       // speed limit for this move, deg/s
bool  byStick[JOINTS];   // true while a joystick drives the joint

uint16_t rec[REC_MAX][JOINTS];   // hundredths of a degree
uint16_t recCount = 0;
uint8_t  recTick  = 0;
float    playMs   = 0;
bool     loopPlay = false;
uint8_t  autoRun  = 0;    // 0 = manual, 1 or 2 = that program, 3 = both in turn
uint8_t  slot     = 0;    // program in use now
bool     fsOk     = false;

Mode     mode      = IDLE;
float    speedPct  = 0.6f;
uint32_t lastStick = 0;
uint32_t lastStep  = 0;
uint32_t lastTx    = 0;

// ====================== SERVO SIGNAL =================================

#if defined(ESP8266)

Servo servo[JOINTS];

void servoStart(uint8_t i, int us) {
  servo[i].attach(JOINT[i].pin, JOINT[i].usMin, JOINT[i].usMax, us);
}
void servoWrite(uint8_t i, int us) {
  servo[i].writeMicroseconds(us);
}

#else   // ESP32: hardware PWM, 50 Hz, 14 bit (1.2 us steps)

uint32_t usToDuty(int us) { return (uint32_t)us * 16384UL / 20000UL; }

void servoWrite(uint8_t i, int us) {
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(JOINT[i].pin, usToDuty(us));
#else
  ledcWrite(i, usToDuty(us));
#endif
}
void servoStart(uint8_t i, int us) {
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttach(JOINT[i].pin, 50, 14);
#else
  ledcSetup(i, 50, 14);
  ledcAttachPin(JOINT[i].pin, i);
#endif
  servoWrite(i, us);
}

#endif

// ====================== THE BROWSER APP ================================

static const char PAGE[] PROGMEM = R"APPPAGE(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#232b2e">
<title>Robotic Arm Controller</title>
<style>
:root{--bg:#171d1f;--card:#232b2e;--line:#39454a;--ink:#f1f5f0;--dim:#a9b6b0;--go:#2a9c12;--lime:#5be30f;--rec:#d0262c;--well:#2e383c;--track:#435056;--thumb:var(--lime)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;overflow:hidden;background:var(--bg);color:var(--ink);font:14px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:none}
button,select,input[type=text]{font-family:inherit;font-size:14px;font-weight:600;line-height:1.1;color:var(--ink);background:var(--well);border:1px solid var(--line);border-radius:10px;min-height:40px;padding:0 10px;touch-action:manipulation}
button:active{filter:brightness(1.25)}
button:disabled{opacity:.38}
:focus-visible{outline:3px solid var(--lime);outline-offset:1px}
svg.i{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;flex:none}
[hidden]{display:none!important}
#app{height:100vh;height:100dvh;display:grid;grid-template:"top top top" 50px "s0 mid s1" minmax(0,1fr) "bar bar bar" auto/minmax(0,1fr) minmax(290px,1.9fr) minmax(0,1fr);gap:0 12px}
header{grid-area:top;background:var(--card);border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px;padding:0 max(12px,env(safe-area-inset-right)) 0 max(12px,env(safe-area-inset-left))}
header img{width:38px;height:38px;border-radius:9px;flex:none}
header>button{min-height:36px;white-space:nowrap}
#tabs{display:flex;background:var(--bg);border-radius:11px;padding:3px;flex:none}
#tabs button{min-height:34px;background:none;border:0;color:var(--dim);padding:0 14px;border-radius:8px}
#tabs button[aria-selected=true]{background:var(--lime);color:#10210a}
#mode{display:flex;align-items:center;gap:8px;flex:1;min-width:0;background:none;border:0;text-align:left;padding:0 4px;font-size:14px}
#mode span{padding:4px 0;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
#led{width:11px;height:11px;border-radius:50%;background:#ff5a5f;flex:none}
.on #led{background:var(--lime)}
.recm #mode{color:#ff9a9d}
.sw{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:0;min-width:0;touch-action:none;color:var(--dim);font-size:13px;text-align:center;overflow:hidden}
#s0{grid-area:s0;padding-left:max(12px,env(safe-area-inset-left))}#s1{grid-area:s1;padding-right:max(12px,env(safe-area-inset-right))}
.st{position:relative;border-radius:50%;background:radial-gradient(circle,#1b2224 0 52%,var(--card) 53%);border:2px solid var(--line);touch-action:none;flex:none;margin:12px 0 0}
.st svg{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--dim);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.kn{position:absolute;z-index:1;left:50%;top:50%;width:42%;height:42%;margin:-21% 0 0 -21%;border-radius:50%;background:radial-gradient(circle,#10210a 0 34%,var(--lime) 35% 66%,#3aa80a 67%);box-shadow:0 4px 10px #0009}
.held{border-color:var(--lime)}
.lock .sw{opacity:.45}
#mid{grid-area:mid;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:10px;padding:8px 0;min-height:0}
#view{position:relative;background:linear-gradient(#fbfdf9,#dfe8da);border-radius:14px;overflow:hidden;min-height:0}
#cv{position:absolute;inset:0;width:100%;height:100%}
#tag{position:absolute;left:8px;top:7px;font-size:12px;font-weight:600;color:#fff;background:#1d2326;border-radius:6px;padding:2px 8px}
#joints{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:4px 12px;overflow:auto;min-height:0;display:flex;flex-direction:column;justify-content:space-evenly}
.j{display:grid;grid-template-columns:1fr auto;align-items:center;flex:none}
.j b{font-variant-numeric:tabular-nums;font-weight:600}
.j input{grid-column:1/-1}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;min-width:0;height:28px;margin:0;background:transparent;touch-action:none}
input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:var(--track)}
input[type=range]::-moz-range-track{height:6px;border-radius:3px;background:var(--track)}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;margin-top:-8px;border-radius:50%;background:var(--thumb);border:0}
input[type=range]::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:var(--thumb);border:0}
#foot{grid-area:bar;padding:0 max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
.bar{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}
.bar button{min-height:50px;padding:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:13px;white-space:nowrap}
.prog{height:4px;border-radius:2px;background:var(--well);overflow:hidden;margin-bottom:8px}
.prog i{display:block;height:100%;width:0;background:var(--lime)}
#rec{color:#fff;background:var(--rec);border-color:var(--rec)}
.g{color:#fff;background:#23800f;border-color:#23800f}
.stop{color:#1d2326;background:#f1f5f0;border-color:#f1f5f0}
#loop[aria-pressed=true]{border:2px solid var(--lime);color:var(--lime)}
#spd b{font-size:15px;line-height:18px;font-variant-numeric:tabular-nums}
/* auto screen */
#cards{display:none}
.auto .sw,.auto #joints,.auto #bar{display:none}
.auto #mid{grid-column:1/-1;grid-template-columns:minmax(0,1fr) minmax(0,2fr);padding-left:max(12px,env(safe-area-inset-left));padding-right:max(12px,env(safe-area-inset-right))}
.auto #cards{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:0}
#abar{display:none}.auto #abar{display:grid;grid-template-columns:2fr 1fr 1fr;grid-auto-flow:row}
.p{background:var(--card);border:2px solid var(--line);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:6px;min-height:0;overflow:auto}
.p h2{margin:0;font-size:17px}
.p p{margin:0;color:var(--dim);flex:1}
.p.run{border-color:var(--lime)}
.p button{flex:none;display:flex;align-items:center;justify-content:center;gap:6px}
/* dialogs are light, for reading */
dialog{--bg:#eef2ec;--card:#fff;--line:#c4cdc0;--ink:#1d2326;--dim:#525e56;--well:#fff;--track:#cfd8ca;--thumb:#1c8a0c;border:0;border-radius:16px;padding:16px;width:min(94vw,560px);max-height:94vh;overflow:auto;background:var(--bg);color:var(--ink)}
dialog::backdrop{background:#0b0f10c0}
dialog h2{margin:0 0 4px;font-size:18px}
dialog p{margin:0 0 10px;color:var(--dim)}
dialog ol,dialog ul{margin:0 0 12px;padding-left:20px}
dialog li{margin-bottom:5px}
.done{width:100%;background:#1d2326;color:#fff;border-color:#1d2326;margin-top:10px}
.row{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.row input,.row select{flex:1;min-width:0}
input[type=text]{-webkit-user-select:text;user-select:text;font-size:16px}
.maps{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-bottom:14px}
.maps select{width:100%;margin-top:4px}
.c{border-top:1px solid var(--line);padding:10px 0}
.c .h{display:flex;justify-content:space-between;margin-bottom:4px}
.c .h span{color:var(--dim);font-variant-numeric:tabular-nums}
.c section{display:flex;gap:6px;flex-wrap:wrap}
.c section button{flex:1 0 auto}
#about{width:min(94vw,520px)}
#about>div{display:grid;grid-template-columns:150px 1fr;gap:18px;align-items:center}
#about img{width:150px;height:150px;border-radius:18px}
#about dl{margin:8px 0 0}
#about dt{color:var(--dim)}
#about dd{margin:0 0 8px;font-weight:600;font-size:16px}
#guide{width:min(96vw,900px);height:94vh;padding:0;overflow:hidden}
#guide[open]{display:grid;grid-template-columns:172px minmax(0,1fr)}
#guide nav{background:#1d2326;padding:8px;overflow:auto;display:flex;flex-direction:column;gap:2px}
#guide nav button{background:none;border:0;color:#d5ddd4;text-align:left;min-height:38px;flex:none}
#guide nav button[aria-current=true]{background:#5be30f;color:#10210a}
#guide nav .x{background:#39454a;color:#fff;text-align:center;margin-bottom:6px}
#gb{overflow:auto;padding:16px 20px}
#gb section{display:none;max-width:640px}#gb section.v{display:block}
#gb h2{font-size:20px;margin-bottom:8px}
#gb svg{width:100%;height:auto;margin-bottom:8px}
#gb table{border-collapse:collapse;width:100%;margin-bottom:12px}
#gb th,#gb td{text-align:left;padding:6px 8px 6px 0;border-bottom:1px solid var(--line);vertical-align:top}
#gb code{font-size:13px;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text}
#turn{display:none;position:fixed;inset:0;z-index:9;background:var(--bg);color:#fff;font-size:20px;font-weight:600;align-items:center;justify-content:center;text-align:center;padding:30px}
@media(orientation:portrait) and (max-width:700px){#turn{display:flex}}
@media(max-width:720px){header{gap:6px}#tabs button{padding:0 10px}header>button{padding:0 8px}.bar{gap:6px}.bar button{font-size:12px}}
@media(min-height:560px){body,button{font-size:16px}#app{grid-template-rows:62px minmax(0,1fr) auto}.bar button{min-height:62px;font-size:15px}#mid{padding:16px 0;grid-template:minmax(0,1.3fr) minmax(0,1fr)/1fr}.auto #mid{grid-template:minmax(0,1fr)/minmax(0,1fr) minmax(0,1.4fr)}.sw{font-size:15px}.p{padding:20px;gap:10px}.p h2{font-size:22px}#guide[open]{grid-template-columns:230px minmax(0,1fr)}#gb{padding:28px 34px}}
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="rec1" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="currentColor"/></symbol><symbol id="play1" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></symbol>
<symbol id="loop1" viewBox="0 0 24 24"><path d="M4 11a7 7 0 0 1 7-6h7M15 2l3 3-3 3M20 13a7 7 0 0 1-7 6H6M9 22l-3-3 3-3"/></symbol><symbol id="stop1" viewBox="0 0 24 24"><path d="M6 6h12v12H6z" fill="currentColor"/></symbol>
<symbol id="home1" viewBox="0 0 24 24"><path d="M4 11l8-7 8 7M6 10v10h12V10"/></symbol><symbol id="open1" viewBox="0 0 24 24"><path d="M12 21v-5M12 16L5 11 6 3M12 16l7-5-1-8"/></symbol><symbol id="close1" viewBox="0 0 24 24"><path d="M12 21v-5M12 16l-5-5 4-8M12 16l5-5-4-8"/></symbol></defs></svg>
<div id="app" class="lock">
<header><img src="data:image/webp;base64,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" alt="Robotic Arm">
<div id="tabs" role="tablist"><button id="tm" role="tab" aria-selected="true">Manual</button><button id="ta" role="tab" aria-selected="false">Auto</button></div>
<button id="mode"><i id="led"></i><span id="mt" role="status">Not connected</span></button>
<button id="gd">Guide</button><button id="cal">Setup</button><button id="ab">About</button></header>
<div class="sw" id="s0"></div>
<div id="mid"><div id="view"><canvas id="cv" role="img" aria-label="Moving picture of the robotic arm"></canvas><div id="tag">Demo</div></div><div id="joints"></div><div id="cards"><div class="p" id="p1"><h2>Program 1</h2><p></p><button class="g run1" data-run="1"><svg class="i" aria-hidden="true"><use href="#play1"/></svg>Run</button><button data-save="1">Use my recording</button><button data-reset="1">Restore built-in</button></div><div class="p" id="p2"><h2>Program 2</h2><p></p><button class="g run1" data-run="2"><svg class="i" aria-hidden="true"><use href="#play1"/></svg>Run</button><button data-save="2">Use my recording</button><button data-reset="2">Restore built-in</button></div></div></div>
<div class="sw" id="s1"></div>
<div id="foot"><div class="prog" id="prog"><i></i></div>
<div class="bar" id="bar"><button id="rec"><svg class="i" aria-hidden="true"><use href="#rec1"/></svg><span>Record</span></button><button id="play" class="g"><svg class="i" aria-hidden="true"><use href="#play1"/></svg><span>Play</span></button><button id="loop" aria-pressed="false"><svg class="i" aria-hidden="true"><use href="#loop1"/></svg><span>Loop</span></button><button id="stop" class="stop"><svg class="i" aria-hidden="true"><use href="#stop1"/></svg><span>Stop</span></button><button id="home"><svg class="i" aria-hidden="true"><use href="#home1"/></svg><span>Home</span></button><button id="gop"><svg class="i" aria-hidden="true"><use href="#open1"/></svg><span>Open claw</span></button><button id="gcl"><svg class="i" aria-hidden="true"><use href="#close1"/></svg><span>Close claw</span></button><button id="spd"><b>60%</b><span>Speed</span></button></div>
<div class="bar" id="abar"><button class="g" id="both" data-run="3"><svg class="i" aria-hidden="true"><use href="#play1"/></svg><span>Run both programs</span></button><button id="astop" class="stop"><svg class="i" aria-hidden="true"><use href="#stop1"/></svg><span>Stop</span></button><button id="ahome"><svg class="i" aria-hidden="true"><use href="#home1"/></svg><span>Home</span></button></div></div>
</div>
<div id="turn">Turn the phone sideways to control the arm</div>

<dialog id="guide"><nav><button class="x">Close guide</button><button data-g="g-start">Quick start</button><button data-g="g-wire">Wiring</button><button data-g="g-code">Install the code</button><button data-g="g-man">Manual mode</button><button data-g="g-auto">Auto mode</button><button data-g="g-keys">Keyboard and game controller</button><button data-g="g-lim">Set the limits</button><button data-g="g-fix">If something is wrong</button></nav><div id="gb" tabindex="-1"><section id="g-start"><h2>Quick start</h2>
<ol><li>Wire the servos as shown in <b>Wiring</b>.</li><li>Upload <b>RoboticArm.ino</b> to your board. See <b>Install the code</b>.</li><li>Put the arm near its middle position, keep your hands clear, then switch on the power. All servos go to 90°.</li><li>Join the Wi-Fi <b>RoboticArm</b> with the password <b>arm12345</b>. Stay connected if it says there is no internet.</li><li>Open this app. The light at the top turns green when it is connected.</li><li>Open <b>Setup</b> and save safe limits for every joint before anything else.</li></ol></section>
<section id="g-wire"><h2>Wiring</h2>
<svg viewBox="0 0 640 330" role="img" aria-label="Wiring diagram of the board, four servos and the 5 volt supply">
<g font-family="system-ui,sans-serif" font-size="13" fill="#1d2326">
<rect x="10" y="20" width="170" height="200" rx="10" fill="#1d2326"/><text x="26" y="44" fill="#fff" font-weight="600">ESP32 or NodeMCU</text>
<g fill="#fff"><text x="26" y="76">GPIO 25 or D1</text><text x="26" y="110">GPIO 26 or D2</text><text x="26" y="144">GPIO 27 or D5</text><text x="26" y="178">GPIO 33 or D6</text><text x="26" y="208">GND</text></g>
<g stroke="#e08a00" stroke-width="3" fill="none"><path d="M180 72H420"/><path d="M180 106H420"/><path d="M180 140H420"/><path d="M180 174H420"/></g>
<g fill="#fff" stroke="#1d2326" stroke-width="2"><rect x="420" y="58" width="210" height="28" rx="6"/><rect x="420" y="92" width="210" height="28" rx="6"/><rect x="420" y="126" width="210" height="28" rx="6"/><rect x="420" y="160" width="210" height="28" rx="6"/></g>
<text x="432" y="77">Base servo (big)</text><text x="432" y="111">Shoulder servo</text><text x="432" y="145">Elbow servo</text><text x="432" y="179">Gripper servo (one claw)</text>
<text x="190" y="64">Signal (orange or yellow)</text>
<rect x="190" y="262" width="250" height="56" rx="10" fill="#e4f7da" stroke="#1c8a0c" stroke-width="2"/><text x="206" y="286" font-weight="600">5 V supply, 5 A or more</text><text x="206" y="306">1000 µF capacitor from + to −</text>
<g stroke="#c4161c" stroke-width="3" fill="none"><path d="M440 278H600V188"/></g><text x="470" y="270">+ red, all servos</text>
<g stroke="#1d2326" stroke-width="3" fill="none"><path d="M440 304H620V188"/><path d="M95 220V290H190"/></g><text x="456" y="322">− brown, all servos</text><text x="20" y="312">GND to supply −</text>
</g></svg>
<table><tr><th>Servo</th><th>NodeMCU</th><th>ESP32</th></tr><tr><td>Base (big)</td><td>D1</td><td>GPIO 25</td></tr><tr><td>Shoulder</td><td>D2</td><td>GPIO 26</td></tr><tr><td>Elbow</td><td>D5</td><td>GPIO 27</td></tr><tr><td>Gripper</td><td>D6</td><td>GPIO 33</td></tr></table>
<ul><li>Never power a servo from the board's 3V3 pin.</li><li>The board GND and the supply − must be joined, or the servos will shake.</li><li>Power the board from USB. Keep the supply + away from the board's pins.</li></ul></section>
<section id="g-code"><h2>Install the code</h2>
<ol><li>Install the free Arduino IDE from <b>arduino.cc</b> on a computer.</li><li>Open <b>File, Preferences</b>. In <b>Additional boards manager URLs</b> paste the line for your board:<br><code>https://arduino.esp8266.com/stable/package_esp8266com_index.json</code> for NodeMCU<br><code>https://espressif.github.io/arduino-esp32/package_esp32_index.json</code> for ESP32</li><li>Open <b>Tools, Board, Boards Manager</b> and install <b>esp8266</b> (NodeMCU) or <b>esp32 by Espressif</b>.</li><li>Open the <b>Library Manager</b> and install <b>WebSockets</b> by Markus Sattler.</li><li>Open <b>RoboticArm.ino</b> from the ZIP file.</li><li>Connect the board by USB. Choose <b>NodeMCU 1.0 (ESP-12E Module)</b> or <b>ESP32 Dev Module</b>, and its port.</li><li>Press <b>Upload</b>. If an ESP32 stays at "Connecting", hold its BOOT button until the upload starts.</li></ol>
<p>No port in the list? Try another USB cable, because some only charge. Then install the CH340 or CP2102 driver, whichever USB chip your board has.</p></section>
<section id="g-man"><h2>Manual mode</h2><p>You control the arm yourself.</p>
<ul><li><b>Left joystick:</b> base and shoulder. <b>Right joystick:</b> gripper and elbow. Push further to move faster.</li><li><b>Sliders:</b> send one joint to an exact angle.</li><li><b>Speed:</b> tap to change the top speed of the joysticks.</li><li><b>Record:</b> press it, move the arm, then press <b>Finish</b>. It keeps up to 90 seconds, even after power off. A new recording replaces the old one.</li><li><b>Play:</b> repeats your recording. Turn on <b>Loop</b> to keep repeating it.</li><li><b>Stop:</b> stops the arm at once.</li></ul></section>
<section id="g-auto"><h2>Auto mode</h2><p>The arm moves by itself, using two saved programs.</p>
<ul><li><b>Run both:</b> plays Program 1, then Program 2, and repeats until you press <b>Stop</b>.</li><li><b>Run</b> on one program repeats only that program.</li><li><b>Built-in programs:</b> Program 1 is pick and place. Program 2 is a wave.</li><li><b>Use my recording:</b> record a movement in Manual, then save it as Program 1 or 2.</li><li><b>Restore:</b> brings the built-in program back.</li></ul>
<p>Set the joint limits first and watch the first run closely. Auto keeps running even if the phone or PC disconnects. To stop it then, reconnect and press Stop, or switch off the servo supply.</p></section>
<section id="g-keys"><h2>Keyboard and game controller</h2>
<table><tr><th>Action</th><th>Keyboard</th><th>Game controller</th></tr><tr><td>Base</td><td>A, D</td><td>Left stick or D-pad ↔</td></tr><tr><td>Shoulder</td><td>W, S</td><td>Left stick or D-pad ↕</td></tr><tr><td>Elbow</td><td>↑, ↓</td><td>Right stick ↕</td></tr><tr><td>Gripper</td><td>←, →</td><td>Right stick ↔</td></tr><tr><td>Close, open claw</td><td>C, O</td><td>A, B</td></tr><tr><td>Record, finish</td><td>R</td><td>X</td></tr><tr><td>Play</td><td>P</td><td>Y</td></tr><tr><td>Home</td><td>H</td><td>Start</td></tr><tr><td>Speed</td><td>−, +</td><td>LB, RB</td></tr><tr><td>Stop</td><td>Space or Esc</td><td>Back</td></tr></table>
<p>Connect the controller by USB or Bluetooth, then press any of its buttons once. Button names are for an Xbox type controller.</p></section>
<section id="g-lim"><h2>Set the limits</h2>
<ol><li>Open <b>Setup</b>. Move one joint slowly with its slider.</li><li>Stop just before the arm touches anything and press <b>Save min</b>. Do the same on the other side with <b>Save max</b>.</li><li>Press <b>Full 0–180°</b> if you need more travel, then set the limits again.</li><li>For the gripper, stop where the moving claw just meets the fixed claw.</li><li>If a stick moves the wrong way, press <b>Flip direction</b>. If the claw buttons are reversed, press <b>Swap open/close</b>.</li></ol></section>
<section id="g-fix"><h2>If something is wrong</h2>
<table><tr><th>Problem</th><th>Try this</th></tr><tr><td>App does not connect</td><td>Check that you are on the RoboticArm Wi-Fi. On a phone, turn mobile data off.</td></tr><tr><td>Servos shake or the board restarts</td><td>Use a stronger 5 V supply, add the capacitor and check the common GND.</td></tr><tr><td>One servo does not move</td><td>Check its signal pin, then check that its limits are not too close together.</td></tr><tr><td>A servo hums or gets hot</td><td>It is pushing against something. Press Stop and make its limits smaller.</td></tr><tr><td>Auto is not available</td><td>Upload the newest RoboticArm.ino.</td></tr></table></section>
</div></dialog>

<dialog id="dcon"><h2>Connect to the arm</h2>
<ol><li>Switch on the ESP32 or NodeMCU.</li><li>Join its Wi-Fi hotspot. The name is <b>RoboticArm</b> and the password is <b>arm12345</b>, unless you changed them.</li><li>If your device says there is no internet, stay connected.</li></ol>
<div class="row"><label for="addr">Address</label><input id="addr" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
<div class="row"><button id="wifi" style="flex:1">Open Wi-Fi settings</button><button id="go" style="flex:1;background:var(--go);color:#fff">Connect</button></div>
</dialog>

<dialog id="dset"><h2>Joysticks</h2><p>Choose which joint each direction moves.</p><div class="maps" id="maps"></div>
<h2>Joint limits</h2><p>Move a joint, then save that angle as its limit. Go in small steps and stop before anything touches.</p><div id="cl"></div>
<button class="done">Done</button></dialog>

<dialog id="about"><div><img id="al" alt="Robotic arm logo"><div><h2>Robotic Arm Controller</h2><p>Version 3.0, for ESP32 and NodeMCU</p>
<dl><dt>Made by</dt><dd>Fahad Mahmood and Ubaidur Rahman</dd><dt>Company</dt><dd>UR Frequency</dd><dt>Special thanks to</dt><dd>Claude AI</dd></dl></div></div>
<button class="done">Done</button></dialog>

<script>
var $=function(i){return document.getElementById(i)},app=$('app'),all=function(q){return document.querySelectorAll(q)};
$('al').src=document.querySelector('header img').src;
var ws,cfg=[],mode=0,up=false,lastRx=0,loop=false,has=0,live=[],grip=-1;
var speed=60,tab='m',prog=null,auto=0,slot=0,tabT=0,pad=[0,0,0,0],padB=[];
var axis=[0,0,0,0],keyv=[0,0,0,0],active=0,hold=[],sq={},map=[0,1,3,2];
var NAMES=['Ready','Recording','Moving to start','Playing'],AX=['Left stick ↔','Left stick ↕','Right stick ↔','Right stick ↕'];
function load(k,d){try{return localStorage.getItem(k)||d}catch(e){return d}}
function save(k,v){try{localStorage.setItem(k,v)}catch(e){}}
var page=/^http/.test(location.protocol)?location.hostname:'';
var host=page&&page!='localhost'?page:load('host','192.168.4.1');
function lab(id,t){$(id).querySelector('span').textContent=t}
function tx(s){if(ws&&ws.readyState==1)ws.send(s)}
function secs(ms){return (ms/1000).toFixed(1)+' s'}

/* ---------- connection ---------- */
function connect(){
  var w;lastRx=Date.now();
  try{w=ws=new WebSocket('ws://'+(/:\d+$/.test(host)?host:host+':81')+'/')}catch(e){ws=null;return}
  w.onmessage=function(e){
    if(w!==ws)return;
    lastRx=Date.now();var m;try{m=JSON.parse(e.data)}catch(x){return}
    if(m.cfg){cfg=m.cfg;prog=m.prog||null;build();cards()}else if(m.p&&cfg.length)state(m);
  };
  w.onclose=function(){if(w===ws){down();setTimeout(function(){if(w===ws)connect()},700)}};
}
function reconnect(){var o=ws;connect();down();if(o)try{o.close()}catch(e){}}
function down(){up=false;mode=0;auto=0;look();cards();$('mt').textContent='Not connected, tap here';$('tag').textContent='Demo';buttons()}
setInterval(function(){if(Date.now()-lastRx>3000)reconnect()},1000);

/* ---------- joints, built from what the controller reports ---------- */
var shape='';
function build(){
  var s=cfg.map(function(c){return c.n}).join('|');
  if(s!=shape){
    shape=s;hold=cfg.map(function(){return 0});sq={};
    grip=cfg.findIndex(function(c){return /grip|claw/i.test(c.n)});
    var rest=cfg.map(function(c,i){return i}).filter(function(i){return i!=grip});
    var at=function(k){return k<rest.length?rest[k]:-1};
    map=[at(0),at(1),grip>=0?grip:at(3),at(2)];
    try{var m=JSON.parse(load('map:'+s,'null'));if(m&&m.length==4&&m.every(function(v){return v>=-1&&v<cfg.length}))map=m}catch(e){}
    $('joints').innerHTML='';$('cl').innerHTML='';$('maps').innerHTML='';
    cfg.forEach(function(c,i){
      $('joints').appendChild(row(c,i));
      var d=document.createElement('div');d.className='c';
      d.innerHTML='<div class="h"><b></b><span></span></div><section></section>';
      d.querySelector('b').textContent=c.n;
      var r=row(c,i),sec=d.querySelector('section');d.insertBefore(r,sec);r.firstChild.textContent='Move';
      [['Save min','lo'],['Save max','hi'],['Save home','home'],['Full 0–180°','full'],[i==grip?'Swap open/close':'Flip direction','rev']].forEach(function(b){
        var e=document.createElement('button');e.textContent=b[0];
        e.onclick=function(){tx('C,'+i+','+b[1])};sec.appendChild(e);
      });
      $('cl').appendChild(d);
    });
    AX.forEach(function(t,k){
      var l=document.createElement('label'),q=document.createElement('select');l.textContent=t;
      [{n:'Nothing'}].concat(cfg).forEach(function(c,i){var o=document.createElement('option');o.value=i-1;o.textContent=c.n;q.appendChild(o)});
      q.value=map[k];q.onchange=function(){map[k]=+q.value;save('map:'+shape,JSON.stringify(map));labels()};
      l.appendChild(q);$('maps').appendChild(l);
    });
    labels();
  }
  cfg.forEach(function(c,i){
    all('input[data-i="'+i+'"]').forEach(function(r){r.min=c.lo;r.max=c.hi;if(!up)r.value=c.home});
    $('cl').children[i].querySelector('.h span').textContent=c.lo+'° to '+c.hi+'°, home '+c.home+'°'+(c.rev?', flipped':'');
  });
}
function row(c,i){
  var d=document.createElement('label');d.className='j';
  d.innerHTML='<span></span><b data-b="'+i+'"></b><input type="range" step="0.5" data-i="'+i+'">';
  d.firstChild.textContent=c.n;
  var r=d.querySelector('input');
  r.oninput=function(){hold[i]=Date.now()+600;sq[i]=r.value};
  return d;
}
function labels(){
  var n=function(k){return map[k]>=0&&cfg[map[k]]?cfg[map[k]].n:'Nothing'};
  [0,1].forEach(function(s){$('l'+s).innerHTML='<div></div><div></div>';
    $('l'+s).children[0].textContent='↔ '+n(s*2);$('l'+s).children[1].textContent='↕ '+n(s*2+1)});
}
/* sliders: send only the newest value, 25 times a second at most */
setInterval(function(){for(var i in sq){tx('T,'+i+','+sq[i]);delete sq[i]}},40);

function state(m){
  if(!up&&$('dcon').open)$('dcon').close();
  up=true;mode=m.m;has=m.d;live=m.p;
  auto=m.a||0;slot=m.s||0;if(auto&&tab!='a'&&Date.now()>tabT)tab='a';look();cards();
  var t=auto?'':mode==1?secs(m.t)+' of '+secs(m.x):mode==3?secs(m.t)+' of '+secs(m.d):mode==0&&m.d?secs(m.d)+' saved':'';
  $('mt').textContent=auto?(mode==2?'Moving to start':'Auto, Program '+slot):NAMES[mode]+(t?', '+t:'');$('tag').textContent='Live';
  $('prog').firstChild.style.width=(mode==1?100*m.t/m.x:mode==3?100*m.t/m.d:0)+'%';
  var now=Date.now();
  m.p.forEach(function(v,i){
    all('b[data-b="'+i+'"]').forEach(function(b){b.textContent=v.toFixed(1)+'°'});
    if(now>hold[i])all('input[data-i="'+i+'"]').forEach(function(r){r.value=v});
  });
  buttons();
}
function buttons(){
  $('rec').disabled=!up||mode>1;lab('rec',mode==1?'Finish':'Record');
  $('play').disabled=!up||mode!=0||!has;
  $('stop').disabled=$('home').disabled=$('astop').disabled=$('ahome').disabled=!up;
  $('gop').disabled=$('gcl').disabled=!up||mode>1||grip<0;
  $('cal').disabled=!up||mode!=0;
  all('input[data-i]').forEach(function(r){r.disabled=!up||mode>1});
  if((!up||mode!=0)&&$('dset').open)$('dset').close();
}

/* ---------- buttons ---------- */
function halt(){tx('X')}
function look(){
  app.className=(up?'on':'')+(mode==1?' recm':'')+(!up||mode>1?' lock':'')+(tab=='a'?' auto':'');
  $('tm').setAttribute('aria-selected',tab=='m');$('ta').setAttribute('aria-selected',tab=='a');
}
/* leaving Auto hands control back to the person, so the running program stops */
$('tm').onclick=function(){tab='m';if(auto){tabT=Date.now()+800;halt()}look()};
$('ta').onclick=function(){tab='a';look()};
var BUILT=['Pick and place: reach left, grip, carry to the right, release.','Wave: turn side to side, nod and open the claw.'];
function cards(){
  [1,2].forEach(function(n){
    var own=prog&&prog[n-1],c=$('p'+n);
    c.className='p'+(auto&&slot==n?' run':'');
    c.querySelector('p').textContent=up&&!prog?'Upload the newest Arduino file to use Auto.':own?'Your own recording.':BUILT[n-1];
    c.querySelector('[data-save]').disabled=!up||!prog||mode!=0||!has;
    c.querySelector('[data-reset]').hidden=!own;c.querySelector('[data-reset]').disabled=mode!=0;
  });
  all('[data-run]').forEach(function(b){b.disabled=!up||!prog||mode==1||auto==+b.dataset.run});
}
all('[data-run]').forEach(function(b){b.onclick=function(){tx('A,'+b.dataset.run)}});
all('[data-save]').forEach(function(b){b.onclick=function(){tx('W,'+b.dataset.save)}});
all('[data-reset]').forEach(function(b){b.onclick=function(){tx('Z,'+b.dataset.reset)}});
function setSpeed(v){speed=Math.max(20,Math.min(100,v));$('spd').querySelector('b').textContent=speed+'%'}
$('spd').onclick=function(){setSpeed(speed>=100?20:speed+20)};
function guide(id){
  all('#gb section').forEach(function(s){s.className=s.id==id?'v':''});
  all('#guide nav [data-g]').forEach(function(b){b.setAttribute('aria-current',b.dataset.g==id)});$('gb').scrollTop=0;
}
all('#guide nav [data-g]').forEach(function(b){b.onclick=function(){guide(b.dataset.g)}});
document.querySelector('#guide .x').onclick=function(){$('guide').close()};
$('gd').onclick=function(){$('guide').showModal()};guide('g-start');
/* Android back button: close a window first */
window.appBack=function(){var d=document.querySelector('dialog[open]');if(d)d.close();return !!d};
function claw(open){var c=cfg[grip];if(c)tx('T,'+grip+','+(open!=!!c.rev?c.hi:c.lo))}
$('rec').onclick=function(){tx(mode==1?'R,0':'R,1')};
$('play').onclick=function(){tx('P,'+(loop?1:0))};
$('stop').onclick=$('astop').onclick=halt;
$('home').onclick=$('ahome').onclick=function(){tx('H')};
$('gop').onclick=function(){claw(true)};
$('gcl').onclick=function(){claw(false)};
$('loop').onclick=function(){loop=!loop;this.setAttribute('aria-pressed',loop);tx('L,'+(loop?1:0))};
$('cal').onclick=function(){$('dset').showModal()};
$('ab').onclick=function(){$('about').showModal()};
$('mode').onclick=function(){$('addr').value=host;$('dcon').showModal();$('go').focus()};
$('go').onclick=function(){
  var h=$('addr').value.trim().replace(/^\w+:\/\//,'').replace(/\/.*$/,'');
  if(h){host=h;save('host',h)}
  $('mt').textContent='Connecting';$('dcon').close();reconnect();
};
all('.done').forEach(function(b){b.onclick=function(){b.closest('dialog').close()}});
all('dialog').forEach(function(d){d.addEventListener('click',function(e){if(e.target===d)d.close()})});
if(window.Host&&Host.openWifi)$('wifi').onclick=function(){Host.openWifi()};else $('wifi').style.display='none';

/* ---------- joysticks ---------- */
function curve(v){var a=Math.min(1,Math.abs(v));if(a<.12)return 0;a=(a-.12)/.88;return Math.sign(v)*(a*.35+a*a*.65)}
/* one = only the stronger direction moves, so the claw stays put while the elbow moves */
function stick(s,one){
  var el=$('s'+s),st=document.createElement('div'),kn=document.createElement('div'),tl=document.createElement('div');
  st.className='st';kn.className='kn';tl.id='l'+s;st.innerHTML='<svg viewBox="0 0 100 100"><path d="M46 10l4-4 4 4M46 90l4 4 4-4M10 46l-4 4 4 4M90 46l4 4-4 4"/></svg>';st.appendChild(kn);el.appendChild(st);el.appendChild(tl);
  var id=null,cx,cy,R;
  function size(){var z=Math.max(90,Math.min(el.clientWidth-14,el.clientHeight-64,300));st.style.width=st.style.height=z+'px'}
  new ResizeObserver(size).observe(el);size();
  function mv(e){
    var x=(e.clientX-cx)/R,y=(e.clientY-cy)/R,l=Math.hypot(x,y);if(l>1){x/=l;y/=l}
    if(one){if(Math.abs(x)>Math.abs(y))y=0;else x=0}
    kn.style.transform='translate('+x*R+'px,'+y*R+'px)';
    axis[s*2]=curve(x);axis[s*2+1]=curve(-y);
  }
  function end(e){
    if(id===null||(e&&e.pointerId!==id))return;
    id=null;active--;st.classList.remove('held');kn.style.transform='';axis[s*2]=axis[s*2+1]=0;drive();
  }
  st.addEventListener('pointerdown',function(e){
    if(id!==null||!up||mode>1)return;e.preventDefault();
    id=e.pointerId;active++;st.classList.add('held');try{st.setPointerCapture(id)}catch(x){}
    var r=st.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;R=r.width*.34;mv(e);drive();
  });
  st.addEventListener('pointermove',function(e){if(e.pointerId===id)mv(e)});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(n){st.addEventListener(n,end)});
  addEventListener('blur',function(){end()});
  document.addEventListener('visibilitychange',function(){if(document.hidden)end()});
}
function drive(){
  var v=cfg.map(function(){return 0});
  for(var k=0;k<4;k++)if(map[k]>=0&&map[k]<v.length)v[map[k]]+=axis[k]+keyv[k]+pad[k];
  tx('J,'+speed+','+v.map(function(x){return Math.round(100*Math.max(-1,Math.min(1,x)))}).join(','));
}
/* while a stick is held, repeat its value; the arm stops by itself if these stop arriving */
setInterval(function(){var was=pad.some(Boolean);readPad();if(active>0||was||pad.some(Boolean)||keyv.some(Boolean))drive()},50);
stick(0,false);stick(1,true);labels();

/* ---------- keyboard ---------- */
var KEYS={KeyA:[0,-1],KeyD:[0,1],KeyS:[1,-1],KeyW:[1,1],ArrowLeft:[2,-1],ArrowRight:[2,1],ArrowDown:[3,-1],ArrowUp:[3,1]};
var ACT={KeyC:'gcl',KeyO:'gop',KeyR:'rec',KeyP:'play',KeyH:'home'};
function press(id){if(tab=='m'&&!$(id).disabled)$(id).click()}
addEventListener('keydown',function(e){
  if(document.querySelector('dialog[open]')||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code=='Escape'||e.code=='Space'){e.preventDefault();halt();return}
  if(document.activeElement.type=='range'&&/^Arrow/.test(e.code))return;
  var k=KEYS[e.code];
  if(k){e.preventDefault();if(!e.repeat&&up&&mode<2&&tab=='m'){keyv[k[0]]=k[1];drive()}return}
  if(e.repeat)return;
  if(ACT[e.code])press(ACT[e.code]);
  else if(e.key=='+'||e.key=='=')setSpeed(speed+20);
  else if(e.key=='-')setSpeed(speed-20);
});
/* after a mouse or finger lets go of a slider, the arrow keys go back to the arm */
addEventListener('pointerup',function(){var a=document.activeElement;if(a&&a.type=='range')a.blur()});

/* ---------- game controller ---------- */
function readPad(){
  pad=[0,0,0,0];
  var list=navigator.getGamepads?navigator.getGamepads():[],p=null;
  for(var i=0;i<list.length;i++)if(list[i]&&list[i].connected){p=list[i];break}
  if(!p||!document.hasFocus()||document.hidden){padB=[];return}
  var b=p.buttons.map(function(x){return x.pressed}),hit=function(n){return b[n]&&!padB[n]};
  var first=!padB.length,dlg=document.querySelector('dialog[open]');
  if(!first){
    if(hit(8))halt();
    if(!dlg){
      if(hit(0))press('gcl');if(hit(1))press('gop');if(hit(2))press('rec');if(hit(3))press('play');
      if(hit(9))press('home');if(hit(4))setSpeed(speed-20);if(hit(5))setSpeed(speed+20);
    }
  }
  padB=b;
  if(dlg||!up||mode>1||tab!='m')return;
  var a=p.axes,x=a[2]||0,y=a[3]||0;if(Math.abs(x)>Math.abs(y))y=0;else x=0;
  pad=[curve(a[0]||0)+(b[15]?1:0)-(b[14]?1:0),curve(-(a[1]||0))+(b[12]?1:0)-(b[13]?1:0),curve(x),curve(-y)];
}
addEventListener('gamepadconnected',function(){$('tag').title='Game controller connected'});
function keyoff(){if(keyv.some(Boolean)){keyv=[0,0,0,0];drive()}}
addEventListener('keyup',function(e){var k=KEYS[e.code];if(k&&keyv[k[0]]==k[1]){keyv[k[0]]=0;drive()}});
addEventListener('blur',keyoff);
document.addEventListener('contextmenu',function(e){e.preventDefault()});

/* ---------- moving picture of the arm ---------- */
var cv=$('cv'),g=cv.getContext('2d'),W=0,H=0,cur={base:90,shoulder:90,elbow:90,wrist:90,grip:.5};
new ResizeObserver(function(){var d=Math.min(3,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0)}).observe(cv);
var calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
function find(re){return cfg.findIndex(function(c){return re.test(c.n)})}
function want(t){
  if(!up){t=calm?0:t/1000;return{base:90+55*Math.sin(t*.6),shoulder:98+24*Math.sin(t*.9),elbow:92+30*Math.sin(t*.9+1.9),wrist:90,grip:.5+.5*Math.sin(t*1.8)}}
  var v=function(re,d){var i=find(re);return i>=0&&live[i]!=null?live[i]:d},c=cfg[grip],o=.5;
  if(c&&live[grip]!=null){o=(live[grip]-c.lo)/((c.hi-c.lo)||1);if(c.rev)o=1-o}
  return{base:v(/base|waist/i,90),shoulder:v(/shoulder/i,90),elbow:v(/elbow/i,90),wrist:v(/wrist/i,90),grip:o};
}
function draw(t){
  requestAnimationFrame(draw);
  if(!W||!H||document.hidden)return;
  var w=want(t),D=Math.PI/180;for(var k in cur)cur[k]+=(w[k]-cur[k])*.18;
  g.clearRect(0,0,W,H);
  var yaw=(cur.base-62)*D,tilt=.34,S=Math.min(W/2.45,H/2.35),ox=W/2-S*.62*Math.cos(yaw),oy=Math.min(H-S*.45,H/2+S*.72);
  /* r = reach from the centre, h = height, in arm lengths; the camera looks slightly down */
  function P(r,h){return[ox+S*r*Math.cos(yaw),oy-S*h*Math.cos(tilt)+S*r*Math.sin(yaw)*Math.sin(tilt)]}
  function line(a,b,wd,c){g.strokeStyle=c;g.lineWidth=wd*S;g.lineCap='round';g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}
  function link(a,b,wd){line(a,b,wd,'#1d2326');line(a,b,wd*.3,'#2fb60a')}
  function joint(p,r){[['#1d2326',1],['#54e00a',.72],['#1d2326',.42]].forEach(function(q){g.fillStyle=q[0];g.beginPath();g.arc(p[0],p[1],r*S*q[1],0,7);g.fill()})}
  function disc(y,rx,ht,c,top){var ry=rx*Math.sin(tilt)*S;rx*=S;ht*=S;g.fillStyle=c;g.beginPath();g.ellipse(ox,y,rx,ry,0,0,Math.PI);g.lineTo(ox-rx,y-ht);g.ellipse(ox,y-ht,rx,ry,0,Math.PI,0);g.closePath();g.fill();g.fillStyle=top;g.beginPath();g.ellipse(ox,y-ht,rx,ry,0,0,7);g.fill()}
  g.strokeStyle='#b9c6b3';g.lineWidth=1;[1.1,1.6].forEach(function(q){g.beginPath();g.ellipse(ox,oy+S*.2,q*S,q*S*Math.sin(tilt),0,0,7);g.stroke()});
  disc(oy+S*.2,.62,.1,'#1d2326','#3a4448');
  disc(oy+S*.1,.42,.12,'#1c8a0c','#54e00a');
  var a=cur.shoulder*D,b=a+(cur.elbow-180)*D,c=b+(cur.wrist-90)*D;
  var s=[0,.2],e=[s[0]+.85*Math.cos(a),s[1]+.85*Math.sin(a)],f=[e[0]+.7*Math.cos(b),e[1]+.7*Math.sin(b)];
  var ps=P(s[0],s[1]),pe=P(e[0],e[1]),pf=P(f[0],f[1]);
  line(P(0,0),ps,.26,'#1d2326');
  /* claw: the lower finger is fixed, the upper one turns with the servo */
  function finger(sd,turn,col){
    var q=[[.1,.05],[.2,.19],[.42,.13]].map(function(v){
      var x=v[0],y=v[1]*sd,dx=x-.1,dy=y-.05*sd,ca=Math.cos(turn),sa=Math.sin(turn);x=.1+dx*ca-dy*sa;y=.05*sd+dx*sa+dy*ca;
      return P(f[0]+x*Math.cos(c)-y*Math.sin(c),f[1]+x*Math.sin(c)+y*Math.cos(c))});
    g.lineJoin='round';g.lineCap='round';
    [['#1d2326',.1],[col,.035]].forEach(function(z){g.strokeStyle=z[0];g.lineWidth=z[1]*S;g.beginPath();q.forEach(function(p,i){i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])});g.stroke()});
  }
  finger(-1,0,'#8b989d');finger(1,-.42+cur.grip*1.05,'#54e00a');
  link(ps,pe,.2);link(pe,pf,.15);
  joint(ps,.2);joint(pe,.16);joint(pf,.11);
}
requestAnimationFrame(draw);
cfg=['Base','Shoulder','Elbow','Gripper'].map(function(n,i){return{n:n,lo:i==3?60:10,hi:i==3?120:170,home:90,rev:0}});
build();down();connect();
</script>
</body>
</html>
)APPPAGE";

// ====================== SERVO OUTPUT AND MOTION ======================

int angleToUs(uint8_t i, float deg) {
  return lroundf(JOINT[i].usMin + (JOINT[i].usMax - JOINT[i].usMin) * deg / 180.0f);
}

void output(uint8_t i) {
  static int last[JOINTS];
  int us = angleToUs(i, pos[i]);
  if (us != last[i]) servoWrite(i, last[i] = us);
}

// Moves one joint toward its goal with limited speed and acceleration,
// braking in time so it arrives without a jerk.
void moveJoint(uint8_t i) {
  const float dt = STEP_MS / 1000.0f, acc = JOINT[i].accel;
  float err  = goal[i] - pos[i];
  float dist = fabsf(err);
  float want = min(cap[i], min(sqrtf(1.6f * acc * dist), dist / dt));
  if (err < 0) want = -want;
  vel[i] += constrain(want - vel[i], -acc * dt, acc * dt);
  float next = pos[i] + vel[i] * dt;
  bool passed = (err >= 0) ? (next >= goal[i]) : (next <= goal[i]);
  if (passed && fabsf(vel[i]) <= 2.0f * acc * dt) {
    next = goal[i];
    vel[i] = 0;
  }
  if (next <= cfg.lo[i]) { next = cfg.lo[i]; vel[i] = 0; }
  if (next >= cfg.hi[i]) { next = cfg.hi[i]; vel[i] = 0; }
  pos[i] = next;
}

// Brake smoothly: aim for the point where the joint can come to rest.
void brake(uint8_t i) {
  float d = vel[i] * vel[i] / (1.6f * JOINT[i].accel);
  goal[i] = constrain(pos[i] + (vel[i] < 0 ? -d : d), cfg.lo[i], cfg.hi[i]);
  cap[i] = JOINT[i].maxSpeed;
  byStick[i] = false;
}

void brakeAll() {
  for (uint8_t i = 0; i < JOINTS; i++) brake(i);
}

void goTo(uint8_t i, float deg, float pct) {
  goal[i] = constrain(deg, cfg.lo[i], cfg.hi[i]);
  cap[i] = JOINT[i].maxSpeed * pct;
  byStick[i] = false;
}

void goHome() {
  for (uint8_t i = 0; i < JOINTS; i++) goTo(i, cfg.home[i], 0.6f);
}

// ====================== RECORD AND PLAY ==============================

const char MANUAL_FILE[] = "/rec.bin";

const char *programFile(uint8_t n) { return n == 1 ? "/p1.bin" : "/p2.bin"; }

bool writeMoves(const char *name) {
  if (!fsOk) return false;
  File f = LittleFS.open(name, "w");
  if (!f) return false;
  uint32_t head[2] = { FILE_MAGIC, recCount };
  f.write((const uint8_t *)head, sizeof(head));
  f.write((const uint8_t *)rec, (size_t)recCount * sizeof(rec[0]));
  f.close();
  return true;
}

bool readMoves(const char *name) {
  recCount = 0;
  if (!fsOk || !LittleFS.exists(name)) return false;
  File f = LittleFS.open(name, "r");
  if (!f) return false;
  uint32_t head[2];
  if ((size_t)f.read((uint8_t *)head, sizeof(head)) == sizeof(head) &&
      head[0] == FILE_MAGIC && head[1] <= REC_MAX) {
    size_t bytes = head[1] * sizeof(rec[0]);
    if ((size_t)f.read((uint8_t *)rec, bytes) == bytes) recCount = head[1];
  }
  f.close();
  return recCount > 1;
}

void storePoint() {
  for (uint8_t i = 0; i < JOINTS; i++) rec[recCount][i] = lroundf(pos[i] * 100);
  recCount++;
}

void startRecording() {
  if (mode != IDLE) return;
  recCount = 0;
  recTick = 0;
  storePoint();
  mode = RECORDING;
}

void stopRecording() {
  if (mode != RECORDING) return;
  mode = IDLE;
  brakeAll();
  writeMoves(MANUAL_FILE);
}

uint32_t recordedMs() {
  return recCount > 1 ? (recCount - 1) * REC_MS : 0;
}

void moveToStart() {
  for (uint8_t i = 0; i < JOINTS; i++) goTo(i, rec[0][i] / 100.0f, 0.6f);
  mode = TO_START;
}

void startPlaying() {
  if (mode == IDLE && recCount > 1) moveToStart();
}

// Turns a built-in program into recorded points, inside the saved limits and
// slow enough for every joint.
void buildProgram(const Key *key, uint8_t keys) {
  float from[JOINTS], to[JOINTS];
  recCount = 0;
  for (uint8_t i = 0; i < JOINTS; i++) from[i] = to[i] = cfg.home[i];
  for (uint8_t k = 0; k < keys; k++) {
    const float want[4] = { key[k].base, key[k].shoulder, key[k].elbow, key[k].claw };
    float secs = 0.2f;
    for (uint8_t i = 0; i < JOINTS && i < 4; i++) {
      float w = (i == 3 && cfg.rev[i]) ? -want[i] : want[i];
      to[i] = cfg.home[i] + w * (w > 0 ? cfg.hi[i] - cfg.home[i] : cfg.home[i] - cfg.lo[i]);
      float d = fabsf(to[i] - from[i]);
      secs = max(secs, max(1.5f * d / (0.7f * JOINT[i].maxSpeed), sqrtf(6.0f * d / JOINT[i].accel)));
    }
    uint16_t steps = ceilf(secs * 1000 / REC_MS), pause = 300 / REC_MS;
    for (uint16_t s = 1; s <= steps + pause && recCount < REC_MAX; s++) {
      float x = s >= steps ? 1.0f : (float)s / steps;
      x = x * x * (3 - 2 * x);                 // soft start and stop
      for (uint8_t i = 0; i < JOINTS; i++)
        rec[recCount][i] = lroundf((from[i] + (to[i] - from[i]) * x) * 100);
      recCount++;
    }
    for (uint8_t i = 0; i < JOINTS; i++) from[i] = to[i];
  }
}

void loadProgram(uint8_t n) {
  slot = n;
  if (readMoves(programFile(n))) return;       // the user's own recording
  if (n == 1) buildProgram(PROGRAM_1, sizeof(PROGRAM_1) / sizeof(Key));
  else        buildProgram(PROGRAM_2, sizeof(PROGRAM_2) / sizeof(Key));
}

void stopAll() {
  if (mode == RECORDING) { stopRecording(); return; }
  mode = IDLE;
  brakeAll();
  if (autoRun) {
    autoRun = 0;
    slot = 0;
    readMoves(MANUAL_FILE);                    // bring the manual recording back
  }
}

// 1 or 2 repeats that program, 3 plays both in turn, until Stop.
void startAuto(int which) {
  if (which < 1 || which > 3 || mode == RECORDING) return;
  stopAll();
  autoRun = which;
  loadProgram(which == 2 ? 2 : 1);
  moveToStart();
}

void saveProgram(int n) {
  if (mode == IDLE && (n == 1 || n == 2) && recCount > 1) writeMoves(programFile(n));
}

void resetProgram(int n) {
  if (mode == IDLE && (n == 1 || n == 2) && fsOk && LittleFS.exists(programFile(n)))
    LittleFS.remove(programFile(n));
}

void playStep() {
  playMs += STEP_MS;
  uint32_t n = playMs / REC_MS;
  if (n >= (uint32_t)(recCount - 1)) {
    for (uint8_t i = 0; i < JOINTS; i++) {
      pos[i] = constrain(rec[recCount - 1][i] / 100.0f, cfg.lo[i], cfg.hi[i]);
      vel[i] = 0;
    }
    if (autoRun) {
      loadProgram(autoRun == 3 ? 3 - slot : slot);
      moveToStart();
    } else if (loopPlay) moveToStart();
    else { mode = IDLE; brakeAll(); }
    return;
  }
  float k = playMs / REC_MS - n;               // blend between two points
  for (uint8_t i = 0; i < JOINTS; i++) {
    float a = rec[n][i], b = rec[n + 1][i];
    float p = constrain((a + (b - a) * k) / 100.0f, cfg.lo[i], cfg.hi[i]);
    vel[i] = (p - pos[i]) * 1000.0f / STEP_MS;
    pos[i] = p;
  }
}

// Runs exactly 50 times a second.
void motionStep() {
  if (mode == PLAYING) {
    playStep();
  } else {
    if (millis() - lastStick > STICK_TIMEOUT)
      for (uint8_t i = 0; i < JOINTS; i++)
        if (byStick[i]) brake(i);

    bool still = true;
    for (uint8_t i = 0; i < JOINTS; i++) {
      moveJoint(i);
      if (vel[i] != 0 || fabsf(goal[i] - pos[i]) > 0.05f) still = false;
    }
    if (mode == TO_START && still) { playMs = 0; mode = PLAYING; }

    if (mode == RECORDING && ++recTick >= STEPS_PER_REC) {
      recTick = 0;
      storePoint();
      if (recCount >= REC_MAX) stopRecording();
    }
  }
  for (uint8_t i = 0; i < JOINTS; i++) output(i);
}

// ====================== SAVED LIMITS =================================

void defaultConfig() {
  cfg.magic = FILE_MAGIC;
  for (uint8_t i = 0; i < JOINTS; i++) {
    cfg.lo[i] = JOINT[i].lo;
    cfg.hi[i] = JOINT[i].hi;
    cfg.home[i] = JOINT[i].home;
    cfg.rev[i] = 0;
  }
}

void saveConfig() {
  if (!fsOk) return;
  File f = LittleFS.open("/cfg.bin", "w");
  if (!f) return;
  f.write((const uint8_t *)&cfg, sizeof(cfg));
  f.close();
}

void loadConfig() {
  defaultConfig();
  if (!fsOk) return;
  File f = LittleFS.open("/cfg.bin", "r");
  if (!f) return;
  bool ok = (size_t)f.read((uint8_t *)&cfg, sizeof(cfg)) == sizeof(cfg) && cfg.magic == FILE_MAGIC;
  f.close();
  for (uint8_t i = 0; ok && i < JOINTS; i++)
    ok = cfg.lo[i] >= 0 && cfg.hi[i] <= 180 && cfg.lo[i] < cfg.hi[i] &&
         cfg.home[i] >= cfg.lo[i] && cfg.home[i] <= cfg.hi[i];
  if (!ok) defaultConfig();
}

void changeConfig(uint8_t i, const char *what) {
  if (mode != IDLE || i >= JOINTS || vel[i] != 0) return;
  float p = roundf(pos[i] * 10) / 10;
  if      (!strcmp(what, "lo")   && p < cfg.hi[i] - 5) cfg.lo[i] = p;
  else if (!strcmp(what, "hi")   && p > cfg.lo[i] + 5) cfg.hi[i] = p;
  else if (!strcmp(what, "home")) cfg.home[i] = p;
  else if (!strcmp(what, "full")) { cfg.lo[i] = 0; cfg.hi[i] = 180; }
  else if (!strcmp(what, "rev"))  cfg.rev[i] = !cfg.rev[i];
  else return;
  cfg.home[i] = constrain(cfg.home[i], cfg.lo[i], cfg.hi[i]);
  goal[i] = constrain(goal[i], cfg.lo[i], cfg.hi[i]);
  saveConfig();
}

// ====================== TALKING TO THE APP ===========================

void sendConfig(int client) {            // client -1 = everybody
  char b[48 + JOINTS * 90];
  int n = snprintf(b, sizeof(b), "{\"cfg\":[");
  for (uint8_t i = 0; i < JOINTS; i++)
    n += snprintf(b + n, sizeof(b) - n,
                  "%s{\"n\":\"%s\",\"lo\":%.1f,\"hi\":%.1f,\"home\":%.1f,\"rev\":%d}",
                  i ? "," : "", JOINT[i].name, cfg.lo[i], cfg.hi[i], cfg.home[i], cfg.rev[i]);
  snprintf(b + n, sizeof(b) - n, "],\"prog\":[%d,%d]}",
           fsOk && LittleFS.exists(programFile(1)), fsOk && LittleFS.exists(programFile(2)));
  if (client < 0) ws.broadcastTXT(b);
  else ws.sendTXT((uint8_t)client, b);
}

void sendState() {
  char b[110 + JOINTS * 8];
  uint32_t t = mode == PLAYING ? (uint32_t)playMs : recordedMs();
  int n = snprintf(b, sizeof(b), "{\"m\":%d,\"a\":%d,\"s\":%d,\"t\":%lu,\"d\":%lu,\"x\":%lu,\"p\":[",
                   mode, autoRun, slot, (unsigned long)t, (unsigned long)recordedMs(),
                   (unsigned long)((REC_MAX - 1) * REC_MS));
  for (uint8_t i = 0; i < JOINTS; i++)
    n += snprintf(b + n, sizeof(b) - n, "%s%.1f", i ? "," : "", pos[i]);
  snprintf(b + n, sizeof(b) - n, "]}");
  ws.broadcastTXT(b);
}

// Joystick: values are -100..100 for each joint
void stickCommand(const int v[JOINTS], int pct) {
  if (mode == TO_START || mode == PLAYING) return;
  lastStick = millis();
  speedPct = constrain(pct, 10, 100) / 100.0f;
  for (uint8_t i = 0; i < JOINTS; i++) {
    int s = constrain(v[i], -100, 100);
    if (cfg.rev[i]) s = -s;
    if (s) {
      goal[i] = s > 0 ? cfg.hi[i] : cfg.lo[i];
      cap[i] = JOINT[i].maxSpeed * speedPct * abs(s) / 100.0f;
      byStick[i] = true;
    } else if (byStick[i]) {
      brake(i);
    }
  }
}

// Commands from the app:
//   J,speed,a,b,...   joystick        T,joint,angle   slider
//   R,1 / R,0         record on/off   P,loop          play
//   L,loop            loop on/off     X stop          H home
//   C,joint,what      save a limit
//   A,1 / A,2 / A,3   run program 1, 2 or both
//   W,n               save the recording as program n
//   Z,n               bring back built-in program n
void command(const char *s) {
  int a, v[JOINTS], pct;
  float deg;
  char what[8];
  switch (s[0]) {
    case 'J': {
      pct = atoi(s + 2);
      const char *c = s + 1;
      uint8_t n = 0;
      while (n < JOINTS && (c = strchr(c + 1, ','))) v[n++] = atoi(c + 1);
      if (n == JOINTS) stickCommand(v, pct);
      break;
    }
    case 'T': {
      const char *c = strchr(s + 2, ',');
      if (!c || mode == TO_START || mode == PLAYING) break;
      a = atoi(s + 2);
      deg = atof(c + 1);
      if (a >= 0 && a < JOINTS) goTo(a, deg, 1.0f);
      break;
    }
    case 'R':
      if (s[2] == '1') startRecording(); else stopRecording();
      break;
    case 'P':
      loopPlay = s[2] == '1';
      startPlaying();
      break;
    case 'L': loopPlay = s[2] == '1'; break;
    case 'A': startAuto(atoi(s + 2)); break;
    case 'W': saveProgram(atoi(s + 2)); sendConfig(-1); break;
    case 'Z': resetProgram(atoi(s + 2)); sendConfig(-1); break;
    case 'X': stopAll(); break;
    case 'H':
      if (mode != RECORDING) stopAll();
      goHome();
      break;
    case 'C':
      if (sscanf(s, "C,%d,%7s", &a, what) == 2 && a >= 0 && a < JOINTS) {
        changeConfig(a, what);
        sendConfig(-1);
      }
      break;
  }
}

void onSocket(uint8_t client, WStype_t type, uint8_t *data, size_t len) {
  if (type == WStype_CONNECTED) {
    sendConfig(client);
  } else if (type == WStype_TEXT && len > 0 && len < 64) {
    char b[64];
    memcpy(b, data, len);
    b[len] = 0;
    // every command except X and H carries a value after a comma
    if (len > 2 || b[0] == 'X' || b[0] == 'H') command(b);
  }
}

// ====================== SETUP AND LOOP ===============================

void setup() {
  Serial.begin(115200);
  #if defined(ESP8266)
  fsOk = LittleFS.begin();
#else
  fsOk = LittleFS.begin(true);             // formats the storage the first time
#endif
  loadConfig();
  readMoves(MANUAL_FILE);

  // Servos start one after another so the supply is not hit all at once.
  for (uint8_t i = 0; i < JOINTS; i++) {
    pos[i] = goal[i] = cfg.home[i];
    vel[i] = 0;
    cap[i] = JOINT[i].maxSpeed;
    byStick[i] = false;
    servoStart(i, angleToUs(i, pos[i]));
    delay(500);
  }

  WiFi.persistent(false);
  WiFi.mode(WIFI_AP);
#if defined(ESP8266)
  WiFi.setSleepMode(WIFI_NONE_SLEEP);      // lowest delay
#else
  WiFi.setSleep(false);
#endif
  WiFi.softAP(WIFI_NAME, WIFI_PASS, 6);

  web.on("/", []() { web.send_P(200, "text/html", PAGE); });
  web.onNotFound([]() {
    web.sendHeader("Location", "http://192.168.4.1/");
    web.send(302, "text/plain", "");
  });
  web.begin();

  ws.begin();
  ws.onEvent(onSocket);
  ws.enableHeartbeat(3000, 2000, 2);

  Serial.printf("\nHotspot %s ready, open http://%s\n", WIFI_NAME,
                WiFi.softAPIP().toString().c_str());
  lastStep = millis();
}

void loop() {
  ws.loop();
  web.handleClient();

  uint32_t now = millis();
  if (now - lastStep > 200) lastStep = now - STEP_MS;   // after a long pause do not rush
  while (millis() - lastStep >= STEP_MS) {
    lastStep += STEP_MS;
    motionStep();
  }
  if (now - lastTx >= 100) {
    lastTx = now;
    sendState();
  }
}
