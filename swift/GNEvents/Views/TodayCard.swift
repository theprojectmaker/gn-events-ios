import SwiftUI

/// The top of Home: today's Hebrew date, what's special about it, the next minyan, and the times
/// people actually look up.
struct TodayCard: View {
    @Environment(Local.self) private var local
    @Environment(Router.self) private var router
    @State private var day: [Minyan] = []

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            content(ctx.date)
                // Reload when the day changes, or when the last minyan in the list has passed.
                .task(id: "\(Day.iso(ctx.date))|\(day.contains { $0.at > ctx.date })") { day = await Site.upcoming().list }
        }
    }

    @ViewBuilder private func content(_ now: Date) -> some View {
        let iso = Day.iso(now)
        let z = Schedule.zmanim(iso)
        let tonight = Schedule.zmanim(Day.add(iso, 1))?.chanukah ?? 0
        let nowMin = Day.cal.component(.hour, from: now) * 60 + Day.cal.component(.minute, from: now)
        let sunset = z?.min("Shekiah")
        // With starred shuls, the next minyan at one of them (if there is one left); otherwise any.
        let mine = local.myShuls.isEmpty ? nil : day.first { $0.at > now && local.isMine($0.shul) }
        let next = mine ?? day.first { $0.at > now }

        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(Day.fmt(now, "EEEEMMMd")).font(.subheadline.weight(.semibold)).foregroundStyle(Color.sub)
                Spacer()
                if let z { Text(z.hebrewHe).font(.he(17)).foregroundStyle(Color.ink) }
            }
            if let s = z?.special { Text(s).font(.display(24)).foregroundStyle(Color.ink).padding(.top, 6) }

            if Day.weekday(iso) == 5, let sunset {
                big("Candle lighting", clock(sunset - 18))
            } else if tonight > 0, let sunset {
                big("\(nowMin < sunset ? "Tonight" : "Now"): light \(tonight) candle\(tonight > 1 ? "s" : "")", clock(sunset))
            }

            if let next {
                Button { router.tab = .minyan } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Eyebrow(text: (mine != nil ? "Next at your shul" : "Next minyan") + (Day.iso(next.at) != iso ? " · tomorrow" : ""))
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("\(next.prayer) · \(next.time)").font(.system(size: 17, weight: .bold)).foregroundStyle(Color.teal).lineLimit(1)
                            Text(next.shul).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink).lineLimit(1)
                        }
                        Spacer(minLength: 0)
                        Text(until(next.at, from: now)).font(.footnote.weight(.bold)).foregroundStyle(Color.teal)
                            .padding(.horizontal, 12).padding(.vertical, 6).background(.black, in: .capsule)
                    }
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .padding(.top, 14)
                .overlay(alignment: .top) { Rectangle().fill(Color.line).frame(height: 0.5) }
                .padding(.top, 14)
            }

            // After nightfall today's times are all over, so show tomorrow's.
            let late = z?.min("Tzet Hakokhavim").map { nowMin >= $0 } ?? false
            if let tz = late ? Schedule.zmanim(Day.add(iso, 1)) : z, let z {
                if late {
                    Eyebrow(text: "Tomorrow").frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 14)
                        .overlay(alignment: .top) { Rectangle().fill(Color.line).frame(height: 0.5) }
                        .padding(.top, 14)
                }
                HStack(spacing: 0) {
                    ForEach([("Sunrise", "Sunrise"), ("Shema", "Latest Shema (Gra)"), ("Sunset", "Shekiah"), ("Nightfall", "Tzet Hakokhavim")], id: \.0) { label, key in
                        if let m = tz.min(key) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(label).font(.caption.weight(.semibold)).foregroundStyle(Color.sub)
                                Text(clock(m).replacingOccurrences(of: " AM", with: "").replacingOccurrences(of: " PM", with: ""))
                                    .font(.system(size: 17, weight: .bold)).foregroundStyle(Color.ink).monospacedDigit()
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .opacity(!late && m < nowMin ? 0.45 : 1)
                        }
                    }
                }
                .padding(.top, late ? 8 : 14)
                .overlay(alignment: .top) { if !late { Rectangle().fill(Color.line).frame(height: 0.5) } }
                .padding(.top, late ? 0 : 14)

                Button("All \(tz.times.count) zmanim for \(late ? "tomorrow" : "today")") {
                    router.zmanimRequested = late ? Day.add(iso, 1) : iso
                    router.tab = .minyan
                }
                .font(.subheadline.weight(.bold))
                .frame(maxWidth: .infinity)
                .padding(.top, 14)
            }
        }
        .padding(18)
        .card()
    }

    private func big(_ label: String, _ time: String) -> some View {
        HStack {
            Text(label).font(.subheadline.weight(.bold)).foregroundStyle(.black)
            Spacer()
            Text(time).font(.system(size: 20, weight: .bold)).foregroundStyle(.black)
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .background(Color.teal, in: .rect(cornerRadius: 18))
        .padding(.top, 14)
    }
}
