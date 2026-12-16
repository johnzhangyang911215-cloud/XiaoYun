#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
CACHE="${BUILD_CACHE:-$HOME/Library/Caches/CodexPixelBuild}"
JAVA_HOME="${JAVA_HOME:-$CACHE/amazon-corretto-17.jdk/Contents/Home}"
mkdir -p .build/math-test
"$JAVA_HOME/bin/javac" -d .build/math-test android/src/cn/desk/codexlight/VisionMath.java tests/vision/MathCheck.java
"$JAVA_HOME/bin/java" -cp .build/math-test cn.desk.codexlight.MathCheck
"$JAVA_HOME/bin/javac" -d .build/math-test android/src/cn/desk/codexlight/DeskStories.java tests/vision/StoriesCheck.java
"$JAVA_HOME/bin/java" -cp .build/math-test cn.desk.codexlight.StoriesCheck
