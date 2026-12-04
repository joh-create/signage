# Media3 and OkHttp ship their own consumer rules.
# Manifest-declared components (activities, receivers, services) are kept automatically.
-keepattributes SourceFile,LineNumberTable
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
