#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface WardropOpenCV : NSObject
+ (BOOL)imageHasAlpha:(UIImage *)image;
+ (nullable UIImage *)segmentImage:(UIImage *)garment
                                category:(NSString *)category
                           probabilities:(nullable NSData *)probabilities;
+ (UIImage *)composeBase:(UIImage *)base
                current:(UIImage *)current
                garment:(UIImage *)garment
               category:(NSString *)category
          probabilities:(nullable NSData *)probabilities;
@end

NS_ASSUME_NONNULL_END
