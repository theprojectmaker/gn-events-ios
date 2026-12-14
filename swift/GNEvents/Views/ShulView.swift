import SwiftUI

/// One shul: where it is, its website, and every minyan it has on each day the site publishes.
struct ShulView: View {
    let slug: String
    @Environment(Local.self) private var local
    @Environment(\.openURL) private var openURL
    @State private var picked = Day.iso()
    @State private var day: [Minyan]?

    var body: some View {
        if let place = Schedule.place(slug: slug) {
            TimelineView(.periodic(from: .now, by: 30)) { ctx in content(place, ctx.date) }
                .background(Color.bg)
                .navigationTitle(place.name)
                .navigationBarTitleDisplayMode(.inline)
                .task(id: picked) { day = nil; day = await Site.minyanim(picked).list }
        } else {
            ContentUnavailableView("This shul isn't on gnzmanim.com anymore.", systemImage: "building.columns")
        }
    }

    /// One tap to the next day in the strip, instead of hunting for one.
    @ViewBuilder private func nextDayButton(_ days: [String]) -> some View {
        if let i = days.firstIndex(of: picked), i + 1 < days.count {
            let nextDay = days[i + 1]
            Button { withAnimation { picked = nextDay } } label: {
                Label("See \(i == 0 ? "tomorrow" : Day.fmt(Day.date(nextDay), "EEEE"))", systemImage: "arrow.right")
                    .font(.subheadline.weight(.bold))
            }
            .buttonStyle(.bordered)
        }
    }

    @ViewBuilder private func content(_ place: Place, _ now: Date) -> some View {
        let days = Site.days(now)
        let list = (day ?? []).filter { $0.shul.lowercased() == place.name.lowercased() }
        let next = picked == days[0] ? list.first { $0.at > now } : nil
        let mine = local.isMine(place.name)

        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(place.name).font(.display(24)).foregroundStyle(Color.ink)
                    Text(place.address).font(.subheadline).foregroundStyle(Color.sub)
                    FlowLayout(spacing: 8) {
                        Button { openURL(Directions.url(place.address)) } label: { Label("Directions", systemImage: "location.fill") }
                            .buttonStyle(.borderedProminent).foregroundStyle(.black)
                        Button { withAnimation { local.toggleShul(place.name) } } label: {
                            Label(mine ? "My shul" : "Add to my shuls", systemImage: mine ? "star.fill" : "star")
                        }
                        .buttonStyle(.bordered)
                        .sensoryFeedback(.success, trigger: mine)
                        if let w = place.website, let u = URL(string: w) {
                            Button { openURL(u) } label: { Label("Website", systemImage: "globe") }.buttonStyle(.bordered)
                        }
                    }
                    .font(.subheadline.weight(.bold))
                    .padding(.top, 10)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(18)
                .card()

                DayStrip(days: days, value: $picked)

                if let next {
                    VStack(alignment: .leading, spacing: 2) {
                        Eyebrow(text: "Next here", color: .onTeal)
                        Text("\(next.prayer) · \(next.time)").font(.display(22)).foregroundStyle(.black)
                        Text(until(next.at, from: now) + (next.detail.isEmpty ? "" : " · \(next.detail)")).font(.footnote.weight(.semibold)).foregroundStyle(Color.onTeal)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .background(Color.teal, in: .rect(cornerRadius: 22))
                }

                if day == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 20)
                } else if list.isEmpty {
                    VStack(spacing: 12) {
                        Text((day ?? []).isEmpty ? "Can't load this day right now." : "No minyanim listed here this day.")
                            .font(.subheadline).foregroundStyle(Color.sub)
                        nextDayButton(days)
                    }
                    .frame(maxWidth: .infinity).padding(.top, 20)
                } else {
                    VStack(spacing: 0) {
                        ForEach(Array(list.enumerated()), id: \.offset) { i, m in
                            MinyanRow(m: m, hot: m == next, past: m.at <= now, showUntil: false, now: now, showShul: false)
                                .overlay(alignment: .top) { if i > 0 && m != next && list[i - 1] != next { Rectangle().fill(Color.line).frame(height: 0.5).padding(.leading, 18) } }
                        }
                    }
                    .padding(4)
                    .card()
                    // Everything here today is over: offer tomorrow.
                    if picked == days[0], next == nil { nextDayButton(days).frame(maxWidth: .infinity) }
                }
                Text("From gnzmanim.com · tap a minyan for a reminder").font(.caption).foregroundStyle(Color.sub).frame(maxWidth: .infinity)
            }
            .padding(16)
        }
    }
}
