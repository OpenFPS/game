// How a player speeds up, slows down and tires. Every constant here was fitted
// to timings of the running game: run-up, stopping distance, jump height,
// strafe jumps and the slowdown after landing.
static const float TICK=1.f/60;

// Defaults of the settings a mode can change. See `rules` in motion.cpp.
static float GRAVITY=800,GRIP=4,AIR_GAIN=10,JUMP_HEIGHT=57,STAMINA=1;
static bool AUTO_HOP=false,CSGO=false;
static float HOP_CAP=1.1f,TOP_SPEED=3500;

// On the ground, speed decays by GRIP per second, never slower than at 75.
static const float STOP_SPEED=75;
static float groundGrip(float speed){
    if(speed<.1f)return 1;
    return fmaxf(0,speed-fmaxf(speed,STOP_SPEED)*GRIP*TICK)/speed;
}

// Speed added along the heading this tick: at most `rate` per second, and
// never past the target. In the air the target is small, so turning steers.
static const float GROUND_GAIN=5,AIR_REACH=30;
static const float WALK_SHARE=.52f,CROUCH_SHARE=.34f;
// The real game cannot overcome friction below 60: a scoped sniper crouches at
// a crawl, and walking while crouched stands almost still. Ours still moves.
static const float SLOW_SPEED=66;
static float gain(float along,float target,float rate){
    return fmaxf(0,fminf(target-along,rate*TICK));
}

// A jump tires the legs for about 1.3 s. Until rested, the player runs slower
// and jumps lower. Stored in milliseconds left.
static const float JUMP_FATIGUE=25000.f/19,FATIGUE_LOSS=.00019f;
static float rest(float left){return fmaxf(0,left-1000*TICK);}
static float fatigueDrag(float left){
    return left>0?powf(fmaxf(0,1-left*FATIGUE_LOSS),70*TICK):1;
}
// Ticks to crouch and to stand up on the ground, and how far the feet move when
// the stance changes in the air.
static const float DOWN=24,UP=12,TUCK=8.5f;

// The Counter-Strike: Global Offensive model, chosen by a mode with
// `movement: {game: 'csgo'}`. Every number was fitted to per-tick recordings of
// the running game, in test/reference/movement.
namespace go {
static const float STOP=80,GAIN=5.5f,WALK=.52f,CROUCH=.34f,BASE=250;
// Fatigue runs from 0 to 80. A jump costs 8% of its launch speed and a landing
// 5% of the fall speed. It fades by 60 a second.
static const float JUMP_COST=.08f,LAND_COST=.05f,RECOVERY=60,MOST=80;
static float vigour(float tired){return 1-tired*.01f;}
static float tire(float tired,float cost){return fminf(MOST,tired+cost*STAMINA);}
// Crouching gets slower when it is spammed. `ease` is how much crouch speed is
// missing out of 8: every press and every release costs 2.
static const float QUICK=8,PRESS=2,LEAST=1.5f,REFILL=3,REFILL_MOVED=9,MOVED=64,AGAIN=.4f;
// Close to the ground the player counts as standing on it.
static const float REACH=2,RISING=140,STEP=18;
}

// Climbing, from recordings of the running game: speed up and sideways, the
// share kept sideways, how near the ladder must be, and the push of a jump.
namespace climbing {
static const float SPEED=200,ASIDE=.2f,REACH=2,LEAP=270,GO_SHARE=.78f;
}
