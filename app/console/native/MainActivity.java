package __APP_PACKAGE__;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

/**
 * CI 里 `npx cap add android` 每次都会重建 android/，所以本地改的壳代码不能提交到 android/app/src/main，
 * 只能放在 native/ 由 apply.mjs 在打包前写回来（包名以生成的 MainActivity 为准，APP_ID secret 换包名也不怕）。
 */
public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    // 本地插件：应用内分片下载 APK（不经过浏览器）
    registerPlugin(ApkUpdaterPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
