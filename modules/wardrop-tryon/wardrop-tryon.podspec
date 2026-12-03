require 'json'
package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'wardrop-tryon'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = 'On-device garment segmentation and OpenCV 2D try-on.'
  s.license        = { :type => 'MIT' }
  s.author         = 'Wardrop'
  s.homepage       = 'https://github.com/CemilKorkmaz/wardrop'
  s.source         = { :git => 'https://github.com/CemilKorkmaz/wardrop.git', :tag => s.version }
  s.platform       = :ios, '15.1'
  s.swift_version  = '5.9'
  s.source_files   = '**/*.{swift,h,mm}'
  s.resources      = ['Models/*.mlmodel', 'Resources/*.png']
  s.dependency 'ExpoModulesCore'
  s.dependency 'OpenCV2', '~> 4.5.0'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17',
  }
end
