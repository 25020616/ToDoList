import SwiftUI
import UIKit
import Capacitor

/// Custom bridge controller that disables WKWebView pinch-zoom and zoom bounce
/// so iPhone taps & text inputs behave 100% like a native iOS app.
public class ToDoBridgeViewController: CAPBridgeViewController {
    override open func viewDidLoad() {
        super.viewDidLoad()
        if let scrollView = webView?.scrollView {
            scrollView.bouncesZoom = false
            scrollView.minimumZoomScale = 1.0
            scrollView.maximumZoomScale = 1.0
            scrollView.pinchGestureRecognizer?.isEnabled = false
        }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        ToDoBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
