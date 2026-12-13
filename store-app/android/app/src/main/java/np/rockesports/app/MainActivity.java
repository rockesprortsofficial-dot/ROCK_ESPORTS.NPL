package np.rockesports.app;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.CalendarContract;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.text.DateFormat;

public class MainActivity extends Activity {
    private static final String SITE="https://rockesprortsofficial-dot.github.io/ROCK_ESPORTS.NPL/?app=1";
    private static final int BG=Color.rgb(6,24,42), PANEL=Color.rgb(12,43,68), ACCENT=Color.rgb(63,194,255);
    private LinearLayout content, plans; private JSONArray rows=new JSONArray();
    private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private TextView label(String value,int size){TextView v=new TextView(this);v.setText(value);v.setTextSize(size);v.setTextColor(Color.WHITE);v.setPadding(0,dp(5),0,dp(5));return v;}
    private GradientDrawable bg(int color){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(12));return d;}
    private Button button(String title,Runnable action){Button v=new Button(this);v.setText(title);v.setAllCaps(false);v.setTextColor(Color.WHITE);v.setBackground(bg(PANEL));v.setPadding(dp(12),dp(8),dp(12),dp(8));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.setMargins(0,dp(4),0,dp(4));v.setLayoutParams(p);v.setOnClickListener(w->action.run());return v;}
    private void header(String title){TextView l=label(title,19);l.setTypeface(null,Typeface.BOLD);l.setTextColor(ACCENT);content.addView(l);}
    @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);try {rows=new JSONArray(getPreferences(MODE_PRIVATE).getString("matches","[]"));}catch(JSONException ignored){}
      ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);content=new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);content.setPadding(dp(18),dp(20),dp(18),dp(28));if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);scroll.setClipToPadding(true);scroll.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return WindowInsets.CONSUMED;});}
      scroll.addView(content);setContentView(scroll);if(Build.VERSION.SDK_INT>=30)scroll.requestApplyInsets();
      ImageView mark=new ImageView(this);mark.setImageResource(R.drawable.rock_icon);mark.setContentDescription("ROCK ESPORTS logo");LinearLayout.LayoutParams mp=new LinearLayout.LayoutParams(dp(84),dp(84));mp.gravity=Gravity.CENTER;mark.setLayoutParams(mp);content.addView(mark);
      TextView title=label("ROCK ESPORTS",26);title.setGravity(Gravity.CENTER);title.setTypeface(null,Typeface.BOLD);content.addView(title);
      content.addView(label("Tournament hub • Match planner",15));header("Official website");
      String[][] links={{"Tournament","#tournament"},{"Register","#registration"},{"TDM groups","#tdm-group-division"},{"Classic groups","#group-division"},{"WOW groups","#wow-tournament"},{"Results","#results"},{"Live Broadcast","#live-broadcast"},{"Community","#rockCommunityFeed"},{"Notifications","#notifications"},{"Member Messenger","#rock-meeting-room"}};
      for(String[] link:links)content.addView(button(link[0],()->open(link[1])));
      content.addView(label("Website sections open using your phone's browser. Website account, media and permissions remain separate.",13));
      header("My match planner • Offline");content.addView(label("Private to this device. Not published to the website.",13));content.addView(button("Add match",()->edit(-1)));
      plans=new LinearLayout(this);plans.setOrientation(LinearLayout.VERTICAL);content.addView(plans);render();
      header("Support");content.addView(button("Official contact",()->open("#contact")));
    }
    private void open(String hash){Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse(SITE+hash));i.addCategory(Intent.CATEGORY_BROWSABLE);try{startActivity(i);}catch(ActivityNotFoundException e){Toast.makeText(this,"Install a web browser.",Toast.LENGTH_LONG).show();}}
    private void persist(){getPreferences(MODE_PRIVATE).edit().putString("matches",rows.toString()).apply();render();}
    private void render(){plans.removeAllViews();if(rows.length()==0)plans.addView(label("No saved matches yet.",14));for(int k=0;k<rows.length();k++){final int idx=k;JSONObject r=rows.optJSONObject(k);if(r==null)continue;LinearLayout c=new LinearLayout(this);c.setOrientation(LinearLayout.VERTICAL);c.setPadding(dp(12),dp(12),dp(12),dp(12));c.setBackground(bg(PANEL));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.setMargins(0,dp(5),0,dp(5));plans.addView(c,p);c.addView(label(r.optString("title")+" • "+r.optString("mode"),18));c.addView(label(DateFormat.getDateTimeInstance().format(new Date(r.optLong("time")))+"\n"+r.optString("score")+"\n"+r.optString("note"),14));c.addView(button("Edit match",()->edit(idx)));c.addView(button("Add to device calendar",()->calendar(r)));c.addView(button("Delete local match",()->new AlertDialog.Builder(this).setMessage("Delete this private match only?").setNegativeButton("Cancel",null).setPositiveButton("Delete",(d,w)->{rows.remove(idx);persist();}).show()));}}
    private EditText input(String hint,String text,int max){EditText e=new EditText(this);e.setHint(hint);e.setText(text);e.setTextColor(Color.WHITE);e.setHintTextColor(Color.LTGRAY);e.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(max)});return e;}
    private void edit(int index){JSONObject old=index>=0?rows.optJSONObject(index):new JSONObject();if(old==null)return;
      LinearLayout f=new LinearLayout(this);f.setOrientation(LinearLayout.VERTICAL);f.setPadding(dp(18),dp(8),dp(18),dp(8));
      EditText name=input("Match name",old.optString("title"),100),score=input("Score (optional)",old.optString("score"),60),notes=input("Notes (optional)",old.optString("note"),500);f.addView(name);
      Spinner mode=new Spinner(this);String[] modes={"TDM","CLASSIC","WOW"};ArrayAdapter<String> a=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,modes);mode.setAdapter(a);mode.setSelection(Math.max(0,Arrays.asList(modes).indexOf(old.optString("mode"))));f.addView(mode);
      Calendar time=Calendar.getInstance();time.setTimeInMillis(old.optLong("time",System.currentTimeMillis()+3600000));Button date=button(DateFormat.getDateTimeInstance().format(time.getTime()),()->{});date.setOnClickListener(v->new DatePickerDialog(this,(p,y,m,d)->{time.set(y,m,d);new TimePickerDialog(this,(t,h,min)->{time.set(Calendar.HOUR_OF_DAY,h);time.set(Calendar.MINUTE,min);time.set(Calendar.SECOND,0);date.setText(DateFormat.getDateTimeInstance().format(time.getTime()));},time.get(Calendar.HOUR_OF_DAY),time.get(Calendar.MINUTE),true).show();},time.get(Calendar.YEAR),time.get(Calendar.MONTH),time.get(Calendar.DAY_OF_MONTH)).show());f.addView(date);f.addView(score);f.addView(notes);
      ScrollView dialogScroll=new ScrollView(this);dialogScroll.addView(f);AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Private match").setView(dialogScroll).setNegativeButton("Cancel",null).setPositiveButton("Save",null).create();dialog.setOnShowListener(d->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{String title=name.getText().toString().trim();if(title.isEmpty()){name.setError("Enter a match name");return;}try{JSONObject r=new JSONObject();r.put("title",title).put("mode",mode.getSelectedItem().toString()).put("time",time.getTimeInMillis()).put("score",score.getText().toString()).put("note",notes.getText().toString());if(index<0)rows.put(r);else rows.put(index,r);persist();dialog.dismiss();}catch(JSONException ex){Toast.makeText(this,"Could not save",Toast.LENGTH_SHORT).show();}}));dialog.show();}
    private void calendar(JSONObject r){Intent event=new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI).putExtra(CalendarContract.Events.TITLE,r.optString("title")).putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME,r.optLong("time")).putExtra(CalendarContract.EXTRA_EVENT_END_TIME,r.optLong("time")+3600000).putExtra(CalendarContract.Events.DESCRIPTION,r.optString("mode")+" • "+r.optString("note"));try{startActivity(event);}catch(ActivityNotFoundException e){Toast.makeText(this,"Calendar app not available.",Toast.LENGTH_LONG).show();}}
}
