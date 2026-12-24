import SwiftUI

// Black like the icon, light teal from the logo. Posters supply the other colors.
extension Color {
    static let bg = Color.black
    static let card = Color(hex: 0x131B1D)
    static let line = Color(hex: 0x1C2729)
    static let ink = Color(hex: 0xF2F8F9)
    static let sub = Color(hex: 0x8FA9AE)
    static let teal = Color(hex: 0xA5D4DA)
    static let deep = Color(hex: 0x4A9DA8)
    static let coral = Color(hex: 0xFF8A6B)
    static let danger = Color(hex: 0xE5736E)
    static let onTeal = Color(hex: 0x1D4A50)

    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: alpha)
    }

    /// "#add8e6" from gnzmanim.com
    init(css: String) {
        let s = css.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var v: UInt64 = 0
        Scanner(string: s.count == 3 ? s.map { "\($0)\($0)" }.joined() : String(s.prefix(6))).scanHexInt64(&v)
        self.init(hex: UInt32(v))
    }
}
