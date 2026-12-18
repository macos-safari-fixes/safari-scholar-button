#import <AppKit/AppKit.h>
#import <SafariServices/SafariServices.h>

@interface Setup : NSObject <NSApplicationDelegate>
@end

@implementation Setup
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    dispatch_async(dispatch_get_main_queue(), ^{
        [NSApp activate];
        NSAlert *alert = [NSAlert new];
        alert.messageText = @"Scholar Button + BibTeX";
        alert.informativeText = @"In Safari Settings, open Advanced and turn on “Show features for web developers”. In Developer, allow unsigned extensions. In Extensions, enable Scholar Button + BibTeX.\n\nOpen a paper or highlight a title, then click the Scholar toolbar button. Click an author under a paper title to search People. Choose a default citation style under the gear in the popup. Click Cite to copy or Option-click for all formats.\n\nSafari resets the unsigned extensions setting when it quits.";
        [alert addButtonWithTitle:@"Open Safari Settings"];
        [alert addButtonWithTitle:@"Close"];
        if ([alert runModal] != NSAlertFirstButtonReturn) {
            [NSApp terminate:nil];
            return;
        }
        NSString *extensionID = [NSBundle.mainBundle.bundleIdentifier stringByAppendingString:@".Extension"];
        [SFSafariApplication showPreferencesForExtensionWithIdentifier:extensionID completionHandler:^(NSError *error) {
            dispatch_async(dispatch_get_main_queue(), ^{
                if (error) {
                    NSAlert *info = [NSAlert new];
                    info.messageText = @"Open Safari settings manually";
                    info.informativeText = @"In Safari, press ⌘, and enable unsigned extensions under Developer. Then select Extensions and enable Scholar Button + BibTeX. If the extension is missing, move ScholarButton to Applications and open it again.";
                    [info runModal];
                }
                [NSApp terminate:nil];
            });
        }];
    });
}
@end

int main(void) {
    @autoreleasepool {
        NSApplication *application = NSApplication.sharedApplication;
        [application setActivationPolicy:NSApplicationActivationPolicyRegular];
        __attribute__((objc_precise_lifetime)) Setup *delegate = [Setup new];
        application.delegate = delegate;
        [application run];
    }
    return 0;
}
