import Foundation
@main
struct StudioLaunchPolicyCheck {
    static func main() {
        var intent = CameraLaunchIntent()
        precondition(!intent.consume())
        intent.arm(confirmed:false, configured:true, account:true, cameraClosed:true)
        precondition(!intent.consume())
        intent.arm(confirmed:true, configured:false, account:true, cameraClosed:true)
        precondition(!intent.consume())
        intent.arm(confirmed:true, configured:true, account:false, cameraClosed:true)
        precondition(!intent.consume())
        intent.arm(confirmed:true, configured:true, account:true, cameraClosed:false)
        precondition(!intent.consume())
        intent.arm(confirmed:true, configured:true, account:true, cameraClosed:true)
        precondition(intent.consume())
        precondition(!intent.consume())
        intent.arm(confirmed:true, configured:true, account:true, cameraClosed:true)
        intent.cancel()
        precondition(!intent.consume())
        precondition(StudioEditorialPolicy.scene("sponsor", onYouTube:true) == "camera")
        precondition(StudioEditorialPolicy.scene("sponsor", onYouTube:false) == "sponsor")
        precondition(StudioEditorialPolicy.scene("half", onYouTube:true) == "half")
        precondition(StudioEditorialPolicy.permittedClip(fileExtension:"mp4", bytes:100, duration:120))
        precondition(!StudioEditorialPolicy.permittedClip(fileExtension:"exe", bytes:100, duration:2))
        precondition(!StudioEditorialPolicy.permittedClip(fileExtension:"mov", bytes:100, duration:121))
        precondition(!StudioEditorialPolicy.permittedClip(fileExtension:"mov", bytes:100*1024*1024+1, duration:1))
        print("One-shot camera intent, private consent and editorial video policy checks passed.")
    }
}
