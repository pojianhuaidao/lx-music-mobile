# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

-keep class com.reactnativenavigation.views.element.animators.** { *; }
# -keepclassmembers class com.reactnativenavigation.views.element.animators.** { *; }


-keep class org.jaudiotagger.tag.** { *; }


-keep public class com.dylanvann.fastimage.* {*;}
-keep public class com.dylanvann.fastimage.** {*;}


-keep public class * implements com.bumptech.glide.module.GlideModule
-keep public class * extends com.bumptech.glide.module.AppGlideModule
-keep public enum com.bumptech.glide.load.ImageHeaderParser$** {
  **[] $VALUES;
  public *;
}


# FFmpeg 音频桥接模块（方案A）
# NativeModule 与 ReactPackage 由 MainApplication 反射/直接实例化，需保留类名与方法名
-keep class cn.toside.music.mobile.ffmpeg.** { *; }
# JNI 声明类的方法需与 cpp 侧导出的符号名保持一致
-keepclasseswithmembernames class cn.toside.music.mobile.ffmpeg.** {
    native <methods>;
}

# React Native Skia（沉浸式歌词页 Skia 画布）
# native 侧通过 JNI 反射访问 Java 类的 HybridData 字段并注册 View，
# release 开启 R8 后若裁剪该字段会出现 NoSuchFieldError: mHybridData
-keep class com.shopify.reactnative.skia.** { *; }
-keepclassmembers class com.shopify.reactnative.skia.** { *; }
-keep class com.facebook.jni.HybridData { *; }
-keepclassmembers class * { @com.facebook.proguard.annotations.DoNotStrip <fields>; }
-keepclassmembers class * { @com.facebook.proguard.annotations.DoNotStrip <methods>; }
