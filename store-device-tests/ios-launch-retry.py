import subprocess,json,glob,os,time,re
def run(*args,timeout=60,check=True):
    print("RUN", " ".join(args),flush=True)
    r=subprocess.run(args,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout)
    print(r.stdout[-3000:],flush=True)
    if check and r.returncode: raise RuntimeError("exit "+str(r.returncode))
    return r.stdout
apps=glob.glob("store-app/ios/DerivedData/Build/Products/Debug-iphonesimulator/*.app")
assert apps,"No compiled simulator app"
devices=json.loads(subprocess.check_output(["xcrun","simctl","list","devices","available","-j"],text=True))["devices"]
candidates=[v for k,w in devices.items() if "iOS-26" in k for v in w if v.get("isAvailable") and "iPhone" in v["name"]]
assert candidates,"No iOS 26 iPhone simulator"
sim=candidates[0]["udid"]
print("Selected",candidates[0]["name"],sim,flush=True)
try:
    run("xcrun","simctl","boot",sim,timeout=90,check=False)
    run("xcrun","simctl","bootstatus",sim,"-b",timeout=180)
    run("xcrun","simctl","install",sim,apps[0],timeout=60)
    launched=run("xcrun","simctl","launch",sim,"np.rockesports.app",timeout=45)
    result=re.search(r"np\.rockesports\.app:\s*(\d+)",launched);assert result,"Launch PID missing"
    time.sleep(3)
    run("xcrun","simctl","spawn",sim,"ps","-p",result.group(1),timeout=25)
    screenshot=os.path.join(os.environ["RUNNER_TEMP"],"rock-ios-launch.png")
    run("xcrun","simctl","io",sim,"screenshot",screenshot,timeout=30)
    assert os.path.getsize(screenshot)>1000
    print("PASS: native iPhone app launched with live process and screenshot; no website visited.",flush=True)
finally:
    try: run("xcrun","simctl","shutdown",sim,timeout=20,check=False)
    except subprocess.TimeoutExpired: pass
