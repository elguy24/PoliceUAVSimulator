package il.police.uavsim;

import android.app.Application;
import android.content.Context;

public class App extends Application {
  @Override protected void attachBaseContext(Context base) {
    super.attachBaseContext(base);
    com.cySdkyc.clx.Helper.install(this);   // required by DJI Mobile SDK v5 before anything else
  }
}
