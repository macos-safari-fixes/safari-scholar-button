#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
static NSString *readFile(NSString *path) {
    NSError *err=nil;
    NSString *s = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:&err];
    if(!s){NSLog(@"%@",err);exit(2);}
    return s;
}
int main(int argc, const char** argv){
 @autoreleasepool{
    if (argc!=3) return 2;
    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyProhibited];
    WebView *view=[[WebView alloc] initWithFrame:NSMakeRect(0,0,500,468) frameName:nil groupName:nil];
    if (!view) return 2;
    NSString *dir=[NSString stringWithUTF8String:argv[1]];
    NSURL *base = [NSURL fileURLWithPath:dir isDirectory:YES];
    NSString *page=readFile([dir stringByAppendingPathComponent:@"popup.html"]);
    NSString *fixture=readFile([NSString stringWithUTF8String:argv[2]]);
    NSString *injection = [NSString stringWithFormat:@"<head><meta http-equiv='Content-Security-Policy' content=\"connect-src 'none'; img-src 'self' data: file:\"><script>%@</script><script src='profile-session.js'></script>",fixture];
    [view.mainFrame loadHTMLString:[page stringByReplacingOccurrencesOfString:@"<head>" withString:injection] baseURL:base];
    NSDate *end=[NSDate dateWithTimeIntervalSinceNow:7];
    while ([end timeIntervalSinceNow]>0) {
      [[NSRunLoop currentRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.05]];
      NSString *result=[view stringByEvaluatingJavaScriptFromString:@"window.result || ''"];
      if(result.length) {NSLog(@"%@",result);return [result hasPrefix:@"PASS"]?0:1;}
    }
    NSLog(@"No response, %@",[view stringByEvaluatingJavaScriptFromString:@"document.body?.innerHTML.slice(0,450)"]);
    return 1;
 }
}
