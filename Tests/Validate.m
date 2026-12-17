#import <Foundation/Foundation.h>
#import <WebKit/WebKit.h>
#include <stdio.h>

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2) return 2;
        NSURL *url = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
        void (^finish)(WKWebExtension *, NSError *) = ^(WKWebExtension *extension, NSError *error) {
            if (!extension || error) {
                NSLog(@"Cannot open extension: %@", error);
                exit(1);
            }
            NSLog(@"WebKit recognized %@ version %@, manifest %.0f, action %@",
                extension.displayName, extension.version, extension.manifestVersion, extension.displayActionLabel);
            NSLog(@"Permissions %@, host matches %@",extension.requestedPermissions, extension.requestedPermissionMatchPatterns);
            NSArray *issues = extension.errors;
            if (issues.count) NSLog(@"Errors: %@", issues);
            exit(issues.count || !extension.displayName || !extension.manifest[@"action"][@"default_popup"] ? 1 : 0);
        };
        if ([url.pathExtension isEqual:@"appex"]) {
            [WKWebExtension extensionWithAppExtensionBundle:[NSBundle bundleWithURL:url] completionHandler:finish];
        } else {
            [WKWebExtension extensionWithResourceBaseURL:url completionHandler:finish];
        }
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 12*NSEC_PER_SEC),dispatch_get_main_queue(), ^{exit(3);});
        [[NSRunLoop mainRunLoop] run];
    }
    return 3;
}
