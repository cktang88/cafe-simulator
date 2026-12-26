"""Master original recordings from a private source directory. Requires numpy and ffmpeg."""
from pathlib import Path
import subprocess
import wave
import math
import numpy as np
import sys

source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / "public" / "audio"
# Raw source times. Skip recorder noise and bring the first transient under the player's tap.
takes = {
    "grind": (.521, 3.74), "sift": (.158, 2.5), "press": (.276, 1.96),
    "shot": (.018, 5.15), "pour": (.425, 1.49), "whisk": (.383, 2.27),
    "steam": (.478, 2.9), "blend": (.214, 2.40), "ice": (.044, .922),
    "pack": (.311, 1.45), "plate": (.029, .94), "serve": (.122, .57), "door": (0, .68),
    "lid": (.282, .808), "lid2": (7.94, 8.57), "paper": (5.722, 6.22), "paper2": (1.012, 1.48),
    "saucer": (2.15, 2.64), "saucer2": (5.11, 5.69), "water": (.018, 2.12),
}
originals = {"grind":"burr", "shot":"extraction", "lid":"lids", "lid2":"lids",
             "paper":"lids", "paper2":"lids", "saucer2":"saucer"}
music = ("morning", "dusk", "noon", "quiet", "apricot", "rain")
beds = {"conversation": 27.6, "typing": 28.2, "closed": 21.3, "shower": 19.1, "call": 36.6}
def master(name):
    with wave.open(str(source/(originals.get(name,name) + ".wav"))) as raw:
        assert raw.getsampwidth() == 2
        rate=raw.getframerate()
        x=np.frombuffer(raw.readframes(-1),"<i2").reshape(-1,raw.getnchannels()).astype(np.float32)/32768.
    if name in beds:
        x=x[int(.25*rate):-int(1.36*rate)]
        seam=int(rate*1.4)
        w=np.linspace(0,np.pi*.5,seam)[:,None]
        y=np.concatenate([np.sin(w)*x[:seam]+np.cos(w)*x[-seam:],x[seam:-seam]],axis=0)
        # Correct the inter-channel imbalance before panning in the game.
        # The raw café capture has an unusually strong out-of-phase side.
        # Preserve some width and move the voices back into the center.
        if name in ("closed","conversation","shower"):
            y *= np.mean(np.std(y,axis=0))/np.std(y,axis=0)
            if name in ("conversation","shower"):
                mid=y.mean(axis=1,keepdims=True)
                y=(mid+.31*(y-mid))*1.54
        # Take the edge off close glass ticks and roll the HVAC out
        # of the distant phone ambience. No spoken lines are attached.
        filters={"call":"highpass=f=144,lowpass=f=3550","shower":"highpass=f=83,lowpass=f=8700"}
        y*=10**(beds[name]/20)
        if name=="call":
            # One close syllable 2.5s in breaks the background perspective.
            time=np.arange(len(y))/rate
            y*=np.interp(time,[1.84,2.26,2.91,3.32],[1,.48,.58,1])[:,None]
        if name=="conversation":
            # Tame the isolated cough and louder near-mic exchanges that
            # otherwise announce each pass through this background loop.
            time=np.arange(len(y))/rate
            y*=np.interp(time,
                [17.63,18.02,18.71,19.22,20.24,21.38,21.55,22.01,25.12,25.51,26.09,28.39,28.81,29.51,30.11],
                [1,.64,.64,1,1,.58,.58,1,1,.78,1,1,.63,.65,1])[:,None]*1.05
        limit={"shower":.123,"typing":.369}.get(name,.87)
        y=y/(1+(np.abs(y)/limit)**4)**.25
        # The final filter's impulse response should run across the loop.
        # Warm it up on the end, then remove this lead-in before encoding.
        lead=int(.18*rate)
        y=np.concatenate([y[-lead:],y])
        chain=filters.get(name,"highpass=f=80:width_type=q:width=0.74")+",atrim=start_sample="+str(lead)+",asetpts=N/SR/TB"
        subprocess.run(["ffmpeg","-y","-loglevel","error","-f","s16le","-ar",str(rate),"-ac",str(y.shape[1]),
            "-i","pipe:0","-af",chain,"-codec:a","libmp3lame","-b:a","96k",
            str(target/(name+".mp3"))],input=np.round(y*32765).astype("<i2").tobytes(),check=True)
        print(name,round((len(y)-lead)/rate,3),flush=True)
        return
    if name in takes:
        start, end=takes[name]
        x=x[round(start*rate):round(end*rate)].mean(axis=1,keepdims=True)
        # Level by active blocks, preserving the differences in attack and decay.
        size=rate//20
        rms=np.sqrt(np.mean(np.square(x[:len(x)//size*size].reshape(-1,size)),axis=1))
        x*=10**(-19/20)/np.mean(rms[rms>rms.max()*.21])
        ceiling=10**(-4/20)
        x=ceiling*np.tanh(x/ceiling)
        # Lossy encoding can overshoot on short, bright metal and paper attacks.
        trim={"grind":3.5,"shot":2.5,"lid2":-1.25,"paper":-2.75,"paper2":-.75,
              "pack":2.0,"press":1.75,"sift":5.0,"steam":1.5,"whisk":2.25}
        x*=10**(-trim.get(name,0)/20)
        attack,release=.003,.050
    elif name=="room":
        # Cross the end into the beginning away from the silence at the tail.
        x=x[:int(rate*45)]
        seam=int(rate*2.75)
        angle=np.linspace(0,np.pi*.5,seam)[:,None]
        joint=x[-seam:]*np.cos(angle)+x[:seam]*np.sin(angle)
        x=np.vstack([x[seam:-seam],joint])
        # Bring the close laugh, nearby speaker and crockery accents back
        # behind the foreground service gestures. Start on a quiet stretch.
        time=np.arange(len(x))/rate
        x*=np.interp(time,
            [0,.28,1.19,1.81,2.1,2.83,3.57,10.19,10.58,11.57,12.28,29.85,30.18,30.77,31.34,35.69,36.03,36.85,37.37],
            [1,.60,.64,1,.70,.70,1,1,.46,.53,1,1,.58,.68,1,1,.74,.72,1])[:,None]
        x=np.roll(x,-round(18.7*rate),axis=0)
        x*=10**(11.6/20)
        attack,release=0,0
    else:
        attack,release=.9,4.0
    if attack:
        n=int(attack*rate)
        x[:n]*=np.linspace(0,1,n)[:,None]
    if release:
        n=int(release*rate)
        x[-n:]*=np.cos(np.linspace(0,math.pi*.5,n))[:,None]
    af=["-af","loudnorm=I=-19.5:TP=-3:LRA=11"] if name in music else []
    if name=="grind":
        af=["-af","treble=g=-4:f=4850"]
    subprocess.run(["ffmpeg","-y","-loglevel","error","-f","f32le","-ar",str(rate),"-ac",str(x.shape[1]),
        "-i","pipe:0",*af,"-ar","48000","-codec:a","libmp3lame","-b:a","160k" if name in music else "112k" if name=="room" else "96k",
        "-map_metadata","-1",str(target/(name+".mp3"))],input=x.astype("<f4").tobytes(),check=True)
    print(name, round(len(x)/rate,3),flush=True)

for name in sys.argv[2:] or [*takes,"room",*beds,*music]:
    master(name)
