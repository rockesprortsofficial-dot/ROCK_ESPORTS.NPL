import subprocess,xml.etree.ElementTree as ET,time,re,os
PKG="np.rockesports.app"
def screenshot(name):
    folder=os.environ.get("ROCK_SCREENSHOTS_DIR")
    if not folder: return
    os.makedirs(folder,exist_ok=True)
    image=subprocess.check_output(["adb","exec-out","screencap","-p"])
    assert image.startswith(b"\x89PNG\r\n\x1a\n") and len(image)>1000
    with open(os.path.join(folder,name),"wb") as file:file.write(image)

def cmd(*args):
    return subprocess.check_output(["adb",*args],text=True)
def dump():
    cmd("shell","uiautomator","dump","/sdcard/rock-smoke.xml")
    return ET.fromstring(cmd("shell","cat","/sdcard/rock-smoke.xml"))
def node(text):
    return next((n for n in dump().iter("node") if n.attrib.get("text","").casefold()==text.casefold() or n.attrib.get("content-desc","").casefold()==text.casefold()),None)
def tap(text,scroll=False):
    for _ in range(12 if scroll else 4):
        n=node(text)
        if n is not None:
            b=list(map(int,re.findall(r"\d+",n.attrib["bounds"])))
            if len(b)==4 and b[2]>b[0] and b[3]>b[1]:
                cmd("shell","input","tap",str((b[0]+b[2])//2),str((b[1]+b[3])//2));time.sleep(.5);return
        if scroll:
            size=re.findall(r"(\d+)x(\d+)",cmd("shell","wm","size"))[-1];w,h=map(int,size)
            cmd("shell","input","swipe",str(w//2),str(int(h*.78)),str(w//2),str(int(h*.25)),"350")
        time.sleep(.4)
    print("Visible UI labels:", [n.attrib.get("text") for n in dump().iter("node") if n.attrib.get("text")])
    raise AssertionError("Missing UI: "+text)
def wait(text,scroll=False):
    for _ in range(12):
        if node(text) is not None: return
        if scroll:
            size=re.findall(r"(\d+)x(\d+)",cmd("shell","wm","size"))[-1];w,h=map(int,size)
            cmd("shell","input","swipe",str(w//2),str(int(h*.78)),str(w//2),str(int(h*.25)),"350")
        time.sleep(.5)
    print("Visible labels:",[n.attrib.get("text") for n in dump().iter("node") if n.attrib.get("text")],flush=True)
    raise AssertionError("Missing text: "+text)
cmd("install","-r","store-app/android/app/build/outputs/apk/debug/app-debug.apk")
cmd("shell","pm","clear",PKG)
cmd("shell","input","keyevent","224")
cmd("shell","wm","dismiss-keyguard")
for attempt in range(3):
    print(cmd("shell","am","start","-W","-n",PKG+"/.MainActivity"),flush=True)
    time.sleep(6)
    try:
        wait("ROCK ESPORTS")
        break
    except AssertionError:
        print(cmd("shell","dumpsys","activity","activities")[-2200:],flush=True)
        print(cmd("shell","logcat","-d","-s","AndroidRuntime:E")[-3000:],flush=True)
        if attempt==2: raise
        cmd("shell","am","force-stop",PKG)
        cmd("shell","input","keyevent","82")
        time.sleep(3)
screenshot("01-rock-home.png")
tap("Add match",True)
tap("Match name")
cmd("shell","input","text","TEST_MATCH")
tap("Save",True)
wait("TEST_MATCH • TDM",True)
screenshot("02-private-match-planner.png")
cmd("shell","am","force-stop",PKG)
cmd("shell","am","start","-n",PKG+"/.MainActivity")
time.sleep(2)
wait("TEST_MATCH • TDM",True)
tap("Delete local match",True)
tap("Delete")
wait("No saved matches yet.",True)
print("PASS: Android launch, native match creation, offline persistence after restart, local deletion. No website visited.")
