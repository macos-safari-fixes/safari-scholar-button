#import <Foundation/Foundation.h>

// The extension runs in WebKit and has no native messaging interface.
@interface ScholarHandler : NSObject <NSExtensionRequestHandling>
@end

@implementation ScholarHandler
- (void)beginRequestWithExtensionContext:(NSExtensionContext *)context {
    [context completeRequestReturningItems:@[] completionHandler:nil];
}
@end
