# The bridge talks to the page through a web message listener (no @JavascriptInterface
# reflection), and AndroidX ships its own consumer rules.

# QuickAddOverlay.lookupLabelName reads optional label metadata via reflection when present.
-keepclassmembers class app.opentodo.WidgetModel {
    java.util.List pickableLabels(java.lang.String);
}
-keepclassmembers class app.opentodo.WidgetModel$Label {
    java.lang.String getId();
    java.lang.String getName();
}
