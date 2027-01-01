import SwiftUI

/// The bar at the top of every tab: the tab's name on the left, its buttons and Settings on the
/// right. It stays put while the page scrolls under it.
struct TopBar<Trailing: View, Below: View>: ViewModifier {
    let title: String
    @ViewBuilder var trailing: () -> Trailing
    @ViewBuilder var below: () -> Below
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router

    func body(content: Content) -> some View {
        content
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                VStack(spacing: 10) {
                    HStack(spacing: 8) {
                        Text(title).font(.display(30)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.5).accessibilityAddTraits(.isHeader)
                        Spacer(minLength: 8)
                        trailing()
                        TopBarButton(icon: "gearshape", label: "Settings", dot: (store.admin && !store.pending.isEmpty) || store.account?.app?.status == "denied") {
                            router.settings = true
                        }
                    }
                    below()
                }
                .dynamicTypeSize(...DynamicTypeSize.accessibility1) // it stays on screen: it may not fill it
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 10)
                .background {
                    Rectangle().fill(.ultraThinMaterial).overlay(Color.bg.opacity(0.55))
                        .overlay(alignment: .bottom) { Rectangle().fill(Color.line).frame(height: 0.5) }
                        .ignoresSafeArea(edges: .top)
                }
            }
    }
}

/// A round button for the top bar.
struct TopBarButton: View {
    let icon: String
    let label: String
    var dot = false
    var on = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.display(16))
                .foregroundStyle(on ? .black : Color.teal)
                .frame(width: 44, height: 44)
                .background(on ? Color.teal : Color.card, in: .circle)
                .overlay(alignment: .topTrailing) {
                    if dot { Circle().fill(Color.coral).frame(width: 10, height: 10).offset(x: -1, y: 1) }
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityValue(dot ? "Needs attention" : "")
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// A text button for the top bar ("Today").
struct TopBarText: View {
    let text: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(text).font(.subheadline.weight(.semibold)).foregroundStyle(Color.teal)
                .padding(.horizontal, 14).frame(minHeight: 44)
                .background(Color.card, in: .capsule)
        }
        .buttonStyle(.plain)
    }
}

extension View {
    func topBar(_ title: String) -> some View {
        modifier(TopBar(title: title, trailing: { EmptyView() }, below: { EmptyView() }))
    }
    func topBar(_ title: String, @ViewBuilder trailing: @escaping () -> some View) -> some View {
        modifier(TopBar(title: title, trailing: trailing, below: { EmptyView() }))
    }
    func topBar(_ title: String, @ViewBuilder trailing: @escaping () -> some View, @ViewBuilder below: @escaping () -> some View) -> some View {
        modifier(TopBar(title: title, trailing: trailing, below: below))
    }
}
